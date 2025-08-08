import { http, createPublicClient, parseAbiItem, Address, decodeEventLog } from 'viem'
import { base } from 'viem/chains'
import { getConnection, closeConnection, getProjectCount, insertContractEvent, createIndexerRun, updateIndexerRunProgress, completeIndexerRun, failIndexerRun, getLastProcessedBlock } from './database.js'
import dotenv from 'dotenv'

// Load environment variables
dotenv.config()

// Parse CLI argument for project_id
const projectIdArg = process.argv.find(arg => arg.startsWith('--project-id='));
const projectIdFilter = projectIdArg ? projectIdArg.split('=')[1] : undefined;

// Events we want to track
const TOKEN_EVOLVED_EVENT = parseAbiItem('event TokenEvolved(address indexed owner, uint256 indexed parentId, uint256 indexed newTokenId)')
const TOKEN_REGENERATED_EVENT = parseAbiItem('event TokenRegenerated(address indexed minter, uint256 indexed oldTokenId, uint256 indexed newTokenId)')
const TOKEN_LIQUIDATED_EVENT = parseAbiItem('event TokenLiquidated(address indexed owner, uint256 indexed tokenId, uint256 mintPrice)')
const METADATA_LOCKED_EVENT = parseAbiItem('event MetadataLocked(uint256 indexed tokenId, address indexed owner, bool locked)')
const SEED_FULFILLED_EVENT = parseAbiItem('event SeedFulfilled(uint256 indexed tokenId, bytes32 seed)')

// Create client for Base chain
const client = createPublicClient({
    chain: base,
    transport: http(),
})

// Store for discovered contract events
const discoveredEvents: Array<{
    contractAddress: Address
    functionName: string
    transactionHash: string
    blockNumber: bigint
    blockTimestamp: bigint
    from: Address
    to?: Address
    parentId?: bigint
    tokenId?: bigint
    newTokenId?: bigint
    amount?: bigint
    permission?: number
    mintPrice?: bigint
    gasUsed?: bigint
    gasPrice?: bigint
}> = []

// Configuration for efficient scanning
const SCAN_CONFIG = {
    BATCH_SIZE: 500n, // Reduced batch size to avoid rate limits
    START_BLOCK: 32305810n, // Start from the same block as project creation
    SMART_SCANNING: true,
    // Rate limiting configuration
    RPC_DELAY_MS: 500, // Delay between RPC calls
    BATCH_DELAY_MS: 500, // Delay between batches
    MAX_CONCURRENT_REQUESTS: 3, // Limit concurrent requests
    RETRY_ATTEMPTS: 3, // Number of retry attempts for failed requests
    RETRY_DELAY_MS: 1000, // Delay before retrying
} as const

async function getProjectContracts(): Promise<Array<{address: Address, startBlock: bigint}>> {
    const pool = await getConnection()
    
    try {
        let query = 'SELECT project_token_address, block_number FROM projects';
        let params: any[] = [];
        
        if (projectIdFilter) {
            query += ' WHERE project_id = ?';
            params.push(projectIdFilter);
        }
        
        query += ' ORDER BY block_number ASC';
        const [rows] = await pool.execute(query, params);
        const result = rows as any[]
        
        if (projectIdFilter) {
            console.log(`🔎 Filtering for project_id: ${projectIdFilter}`);
        }
        
        console.log(`📋 Found ${result.length} projects in database:`)
        result.forEach((row, index) => {
            console.log(`   ${index + 1}. ${row.project_token_address} (block ${row.block_number})`)
        })
        
        return result.map(row => ({
            address: row.project_token_address as Address,
            startBlock: BigInt(row.block_number)
        }))
    } catch (error) {
        console.error('❌ Error getting project contracts:', error)
        throw error
    }
}

async function scanContractEvents(contractAddress: Address, fromBlock: bigint, toBlock: bigint): Promise<number> {
    console.log(`🔍 Scanning contract ${contractAddress} from block ${fromBlock} to ${toBlock}...`)

    try {
        // Get all logs for this contract in this range with retry logic
        let logs: any[] = []
        for (let attempt = 0; attempt < SCAN_CONFIG.RETRY_ATTEMPTS; attempt++) {
            try {
                logs = await client.getLogs({
                    address: contractAddress,
                    fromBlock,
                    toBlock,
                })
                break
            } catch (error) {
                if (attempt === SCAN_CONFIG.RETRY_ATTEMPTS - 1) {
                    throw error
                }
                console.log(`⚠️ RPC error, retrying in ${SCAN_CONFIG.RETRY_DELAY_MS}ms... (attempt ${attempt + 1}/${SCAN_CONFIG.RETRY_ATTEMPTS})`)
                await new Promise(resolve => setTimeout(resolve, SCAN_CONFIG.RETRY_DELAY_MS))
            }
        }

        console.log(`📊 Found ${logs.length} logs for contract ${contractAddress}`)

        if (logs.length === 0) {
            return 0
        }

        // Filter logs to only include those emitted by this contract
        const contractLogs = logs.filter(log => {
            // Only process logs where this contract emitted the event
            return log.address.toLowerCase() === contractAddress.toLowerCase()
        })

        console.log(`📊 Found ${contractLogs.length} logs emitted by contract ${contractAddress}`)

        if (contractLogs.length === 0) {
            return 0
        }

        let processedCount = 0
        const processedTransactions = new Set<string>() // Track processed transactions to avoid duplicates

        // Process logs in smaller batches with rate limiting
        const BATCH_SIZE = 5 // Reduced batch size for processing
        for (let i = 0; i < contractLogs.length; i += BATCH_SIZE) {
            const batch = contractLogs.slice(i, i + BATCH_SIZE)

            // Process batch with rate limiting
            const promises = batch.map(async (log) => {
                // Skip if we've already processed this transaction
                if (processedTransactions.has(log.transactionHash)) {
                    console.log(`⏭️ Skipping already processed transaction: ${log.transactionHash}`)
                    return 0
                }
                try {
                    // Get the transaction details with retry logic
                    let tx, receipt
                    for (let attempt = 0; attempt < SCAN_CONFIG.RETRY_ATTEMPTS; attempt++) {
                        try {
                            tx = await client.getTransaction({ hash: log.transactionHash })
                            receipt = await client.getTransactionReceipt({ hash: log.transactionHash })
                            break
                        } catch (error) {
                            console.log(`⚠️ RPC error, retrying in ${SCAN_CONFIG.RETRY_DELAY_MS}ms... (attempt ${attempt + 1}/${SCAN_CONFIG.RETRY_ATTEMPTS})`)
                            if (attempt === SCAN_CONFIG.RETRY_ATTEMPTS - 1) {
                                throw error
                            }
                            await new Promise(resolve => setTimeout(resolve, SCAN_CONFIG.RETRY_DELAY_MS))
                        }
                    }

                    if (!tx || !receipt || receipt.status !== 'success') {
                        return 0
                    }

                    // Check if this log represents an event we're interested in
                    // Look for specific event signatures in the log topics
                    const eventSignature = log.topics[0]
                    let functionName = ''

                    // Map event signatures to function names
                    // TokenEvolved event indicates evolve/evolveWithEveryone was called
                    if (eventSignature === '0xfbc4e9a0') {
                        functionName = 'evolve' // or evolveWithEveryone - we'll determine from the transaction
                    }
                    // TokenRegenerated event indicates regenerate was called
                    else if (eventSignature === '0xef903c51') {
                        functionName = 'regenerate'
                    }
                    // TokenLiquidated event indicates liquidate was called
                    else if (eventSignature === '0xa3e3c590') {
                        functionName = 'liquidate'
                    }
                    // MetadataLocked event indicates lockMetadata was called
                    else if (eventSignature === '0x4a9201b2') {
                        functionName = 'lockMetadata'
                    }
                    // Transfer event might indicate batchMint was called
                    else if (eventSignature === '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef') {
                        // Check if this is a batch transfer (multiple tokens)
                        functionName = 'batchMint'
                    }
                    // SeedFulfilled event signature - could be from batchMint or execute
                    else if (eventSignature === '0xee54cd279bede6cac79e08069d8021b5159ab3141574127e06d78822ba8a8355') {
                        // Check the transaction input to determine if this was an execute call
                        try {
                            const functionSignature = tx.input.slice(0, 10)
                            console.log(`🔍 SeedFulfilled event detected, checking function signature: ${functionSignature}`)
                            
                            // Check if this is execute (0xe9ae5c53)
                            if (functionSignature === '0xe9ae5c53') {
                                console.log(`🎯 SeedFulfilled from execute function call!`)
                                functionName = 'execute'
                            }
                            // If it's not execute, it's likely batchMint (which is already handled by Transfer events)
                            else {
                                console.log(`🎯 SeedFulfilled from batchMint function call (handled by Transfer events)`)
                                functionName = 'batchMint'
                            }
                        } catch (e) {
                            console.log(`⚠️ Could not decode function signature for SeedFulfilled event:`, e)
                            functionName = 'batchMint' // Default for backward compatibility
                        }
                    }
                    // Execute function event signature (single token mint)
                    else if (eventSignature === '0x03ec14d75c910d763ab7c70a90a965e1a1943a4b5c9c869c67bb221f37b1a2ae') {
                        functionName = 'execute'
                    }
                    // Unknown event signature - let's log it for debugging
                    else {
                        console.log(`🔍 Unknown event signature: ${eventSignature}`)
                        console.log(`🔍 Transaction hash: ${log.transactionHash}`)
                        console.log(`🔍 Contract: ${contractAddress}`)
                        console.log(`🔍 All topics: ${log.topics.join(', ')}`)
                        
                        // Try to decode the transaction input to see what function was called
                        try {
                            const functionSignature = tx.input.slice(0, 10)
                            console.log(`🔍 Function signature: ${functionSignature}`)
                            
                            // Check if this is evolveWithEveryone (0xd5e31ee7)
                            if (functionSignature === '0xd5e31ee7') {
                                console.log(`🎯 Found evolveWithEveryone function call!`)
                                functionName = 'evolveWithEveryone'
                            }
                            // Check if this is execute (0xe9ae5c53)
                            else if (functionSignature === '0xe9ae5c53') {
                                console.log(`🎯 Found execute function call!`)
                                functionName = 'execute'
                            }
                            // Check if this is lockMetadata (0x4bc9444c)
                            else if (functionSignature === '0x4bc9444c') {
                                console.log(`🎯 Found lockMetadata function call!`)
                                functionName = 'lockMetadata'
                            }
                        } catch (e) {
                            console.log(`⚠️ Could not decode function signature:`, e)
                        }
                    }

                    if (!functionName) {
                        console.log(`⚠️ Unknown event signature: ${eventSignature} - skipping`)
                        return 0 // Not an event we're tracking
                    }

                    console.log(`🎯 Found ${functionName} event in tx: ${log.transactionHash}`)

                    // For events, we need to decode the event data instead of function data
                    try {
                        // Extract basic event data
                        let eventData: any = {
                            contractAddress: contractAddress,
                            functionName: functionName,
                            transactionHash: log.transactionHash,
                            blockNumber: log.blockNumber.toString(),
                            blockTimestamp: (await client.getBlock({ blockNumber: log.blockNumber })).timestamp.toString(),
                            from: tx.from,
                            to: contractAddress,
                            gasUsed: receipt.gasUsed?.toString(),
                            gasPrice: tx.gasPrice?.toString(),
                        }

                        console.log('Processing event data:', eventData)

                        // For events, we can extract some basic information from the topics
                        // Topic[0] is the event signature, Topic[1] onwards contain indexed parameters
                        if (log.topics.length > 1) {
                            console.log(`📊 Event has ${log.topics.length - 1} indexed parameters`)
                            
                            // Extract basic information from topics based on event type
                            switch (functionName) {
                                case 'evolve':
                                    // For evolve, extract from TokenEvolved event topics
                                    if (log.topics.length >= 4) {
                                        eventData.parentId = BigInt(log.topics[2]).toString()
                                        eventData.newTokenId = BigInt(log.topics[3]).toString()
                                    }
                                    break
                                case 'evolveWithEveryone':
                                    // For evolveWithEveryone, we'll get token IDs from SeedFulfilled events
                                    // This is handled in the SeedFulfilled event processing section below
                                    break
                                case 'regenerate':
                                    // TokenRegenerated: minter, oldTokenId, newTokenId
                                    if (log.topics.length >= 4) {
                                        eventData.tokenId = BigInt(log.topics[2]).toString()
                                        eventData.newTokenId = BigInt(log.topics[3]).toString()
                                    }
                                    break
                                case 'liquidate':
                                    // TokenLiquidated: owner, tokenId, mintPrice
                                    if (log.topics.length >= 3) {
                                        eventData.tokenId = BigInt(log.topics[2]).toString()
                                    }
                                    break
                                case 'lockMetadata':
                                    // MetadataLocked: tokenId, owner, locked
                                    if (log.topics.length >= 3) {
                                        eventData.tokenId = BigInt(log.topics[1]).toString() // tokenId is indexed topic 1
                                        eventData.permission = log.topics[3] === '0x0000000000000000000000000000000000000000000000000000000000000001' ? 1 : 0 // Assuming 1 for true, 0 for false
                                    }
                                    break
                                case 'batchMint':
                                    // For batchMint, we need to look for SeedFulfilled events
                                    console.log(`📊 BatchMint event data: ${log.data}`)
                                    break
                            }
                        }

                        // For batchMint, execute, and evolveWithEveryone, we need to look for SeedFulfilled events to get token IDs
                        if (functionName === 'batchMint' || functionName === 'execute' || functionName === 'evolveWithEveryone') {
                            const seedFulfilledTokenIds: string[] = []
                            
                            console.log(`🔍 Looking for SeedFulfilled events in transaction ${log.transactionHash}`)
                            console.log(`📊 Transaction has ${receipt.logs.length} total logs`)
                            
                            // Look for SeedFulfilled events in the transaction receipt
                            for (const eventLog of receipt.logs) {
                                console.log(`🔍 Checking log: ${eventLog.address} - topic[0]: ${eventLog.topics[0]}`)
                                if (eventLog.address.toLowerCase() === contractAddress.toLowerCase()) {
                                    try {
                                        const seedFulfilledEvent = decodeEventLog({
                                            abi: [SEED_FULFILLED_EVENT],
                                            data: eventLog.data,
                                            topics: eventLog.topics,
                                        })
                                        if (seedFulfilledEvent.eventName === 'SeedFulfilled') {
                                            const tokenId = seedFulfilledEvent.args.tokenId?.toString()
                                            if (tokenId) {
                                                seedFulfilledTokenIds.push(tokenId)
                                                console.log(`📊 Found SeedFulfilled for token ID: ${tokenId}`)
                                            }
                                        }
                                    } catch (e) {
                                        // Continue to next event
                                    }
                                }
                            }
                            
                            // Create a separate record for each token in the batch/execute/evolveWithEveryone
                            if (seedFulfilledTokenIds.length > 0) {
                                console.log(`📊 Creating ${seedFulfilledTokenIds.length} records for ${functionName}`)
                                
                                for (const tokenId of seedFulfilledTokenIds) {
                                    const tokenEventData = {
                                        ...eventData,
                                        tokenId: tokenId
                                    }
                                    
                                    // Save to database
                                    try {
                                        await insertContractEvent(tokenEventData)
                                        discoveredEvents.push({
                                            contractAddress: contractAddress,
                                            functionName: functionName,
                                            transactionHash: log.transactionHash,
                                            blockNumber: log.blockNumber,
                                            blockTimestamp: BigInt(eventData.blockTimestamp),
                                            from: tx.from,
                                            to: contractAddress,
                                            tokenId: BigInt(tokenId),
                                            gasUsed: eventData.gasUsed ? BigInt(eventData.gasUsed) : undefined,
                                            gasPrice: eventData.gasPrice ? BigInt(eventData.gasPrice) : undefined,
                                        })
                                        
                                        console.log(`✅ Created record for token ID: ${tokenId}`)
                                    } catch (dbError) {
                                        console.error(`❌ Database error for token ID ${tokenId}:`, dbError)
                                    }
                                }
                                
                                // Mark transaction as processed
                                processedTransactions.add(log.transactionHash)
                                return seedFulfilledTokenIds.length
                            } else {
                                console.log(`⚠️ No SeedFulfilled events found for ${functionName}`)
                                // Mark transaction as processed even if no SeedFulfilled events found
                                processedTransactions.add(log.transactionHash)
                                return 0
                            }
                        } else {
                            // For other events (evolve, regenerate, liquidate, lockMetadata), look for additional event data
                            for (const eventLog of receipt.logs) {
                                if (eventLog.address.toLowerCase() === contractAddress.toLowerCase()) {
                                    try {
                                        // Try to decode TokenEvolved event
                                        const evolvedEvent = decodeEventLog({
                                            abi: [TOKEN_EVOLVED_EVENT],
                                            data: eventLog.data,
                                            topics: eventLog.topics,
                                        })
                                        if (evolvedEvent.eventName === 'TokenEvolved') {
                                            eventData.newTokenId = evolvedEvent.args.newTokenId?.toString()
                                            break
                                        }
                                    } catch (e) {
                                        // Continue to next event
                                    }

                                    try {
                                        // Try to decode TokenRegenerated event
                                        const regeneratedEvent = decodeEventLog({
                                            abi: [TOKEN_REGENERATED_EVENT],
                                            data: eventLog.data,
                                            topics: eventLog.topics,
                                        })
                                        if (regeneratedEvent.eventName === 'TokenRegenerated') {
                                            eventData.newTokenId = regeneratedEvent.args.newTokenId?.toString()
                                            break
                                        }
                                    } catch (e) {
                                        // Continue to next event
                                    }

                                    try {
                                        // Try to decode TokenLiquidated event
                                        const liquidatedEvent = decodeEventLog({
                                            abi: [TOKEN_LIQUIDATED_EVENT],
                                            data: eventLog.data,
                                            topics: eventLog.topics,
                                        })
                                        if (liquidatedEvent.eventName === 'TokenLiquidated') {
                                            eventData.mintPrice = liquidatedEvent.args.mintPrice?.toString()
                                            break
                                        }
                                    } catch (e) {
                                        // Continue to next event
                                    }

                                    try {
                                        // Try to decode MetadataLocked event
                                        const lockedEvent = decodeEventLog({
                                            abi: [METADATA_LOCKED_EVENT],
                                            data: eventLog.data,
                                            topics: eventLog.topics,
                                        })
                                        if (lockedEvent.eventName === 'MetadataLocked') {
                                            eventData.tokenId = lockedEvent.args.tokenId?.toString()
                                            break
                                        }
                                    } catch (e) {
                                        // Continue to next event
                                    }
                                }
                            }
                        }

                        // Save to database (for non-batchMint/execute/evolveWithEveryone events)
                        try {
                            await insertContractEvent(eventData)
                            discoveredEvents.push({
                                contractAddress: contractAddress,
                                functionName: functionName,
                                transactionHash: log.transactionHash,
                                blockNumber: log.blockNumber,
                                blockTimestamp: BigInt(eventData.blockTimestamp),
                                from: tx.from,
                                to: contractAddress,
                                tokenId: eventData.tokenId ? BigInt(eventData.tokenId) : 0n,
                                gasUsed: eventData.gasUsed ? BigInt(eventData.gasUsed) : undefined,
                                gasPrice: eventData.gasPrice ? BigInt(eventData.gasPrice) : undefined,
                            })

                            // Mark transaction as processed
                            processedTransactions.add(log.transactionHash)
                            console.log(`✅ Successfully processed ${functionName} event`)
                            return 1
                        } catch (dbError) {
                            console.error(`❌ Database error for transaction ${log.transactionHash}:`, dbError)
                            return 0
                        }

                    } catch (decodeError) {
                        console.log(`⚠️ Could not decode function call:`, decodeError)
                        return 0
                    }

                } catch (error) {
                    console.log(`⚠️ Error processing log:`, error)
                    return 0
                }
            })

            const results = await Promise.all(promises)
            processedCount += results.reduce((sum: number, count: number) => sum + count, 0)

            // Add delay between batches to avoid rate limiting
            if (i + BATCH_SIZE < contractLogs.length) {
                await new Promise(resolve => setTimeout(resolve, SCAN_CONFIG.RPC_DELAY_MS))
            }
        }

        return processedCount

    } catch (error) {
        console.error(`❌ Error scanning contract ${contractAddress}:`, error)
        return 0
    }
}

async function indexContractEvents() {
    console.log('🔍 Starting contract event indexing...')
    console.log(`🌐 Chain: ${base.name} (${base.id})`)
    console.log(`⚙️ Configuration:`, SCAN_CONFIG)

    let runId: number | null = null

    // Initialize database connection
    try {
        await getConnection()
        const projectCount = await getProjectCount()
        console.log(`📊 Database initialized. Projects in database: ${projectCount}`)
    } catch (error) {
        console.error('❌ Failed to initialize database:', error)
        process.exit(1)
    }

    try {
        // Get the last processed block to resume from
        const lastProcessedBlock = await getLastProcessedBlock('contract')
        console.log(`📦 Resuming from block: ${lastProcessedBlock}`)

        // Create a new indexer run
        runId = await createIndexerRun({
            indexerType: 'contract',
            startBlock: lastProcessedBlock,
            batchSize: Number(SCAN_CONFIG.BATCH_SIZE),
            rpcDelayMs: SCAN_CONFIG.RPC_DELAY_MS,
            batchDelayMs: SCAN_CONFIG.BATCH_DELAY_MS,
        })

        // Get all project contract addresses from the database
        const projectContracts = await getProjectContracts()
        console.log(`📋 Found ${projectContracts.length} project contracts to monitor`)

        if (projectContracts.length === 0) {
            console.log('⚠️ No project contracts found. Run the project indexer first.')
            return
        }

        // Get the latest block number
        const latestBlock = await client.getBlockNumber()
        console.log(`📦 Latest block: ${latestBlock}`)

        let totalProcessed = 0
        let totalEvents = 0
        let currentBlock = lastProcessedBlock
        const functionSummary: Record<string, number> = {}

        // Scan each contract
        for (const contract of projectContracts) {
            console.log(`\n🎯 Scanning contract: ${contract.address} (starting from block ${Math.max(Number(currentBlock), Number(contract.startBlock))})`)
            
            let contractStartBlock = BigInt(Math.max(Number(currentBlock), Number(contract.startBlock)))

            // Scan in batches for this contract
            while (contractStartBlock < latestBlock) {
                const toBlock = contractStartBlock + SCAN_CONFIG.BATCH_SIZE > latestBlock
                    ? latestBlock
                    : contractStartBlock + SCAN_CONFIG.BATCH_SIZE

                const processed = await scanContractEvents(contract.address, contractStartBlock, toBlock)
                totalProcessed += processed

                // Update progress in database
                if (runId) {
                    await updateIndexerRunProgress(runId, {
                        lastProcessedBlock: toBlock,
                        totalEventsProcessed: totalEvents,
                        totalTransactionsProcessed: totalProcessed,
                        eventsByFunction: functionSummary,
                    })
                }

                contractStartBlock = toBlock + 1n
                currentBlock = toBlock

                // Progress update
                const progress = ((contractStartBlock - lastProcessedBlock) * 100n / (latestBlock - lastProcessedBlock))
                console.log(`📈 Progress: ${progress}% (${contractStartBlock}/${latestBlock})`)
                
                // Add delay between batches to avoid rate limiting
                await new Promise(resolve => setTimeout(resolve, SCAN_CONFIG.BATCH_DELAY_MS))
            }
        }

        // Update function summary from discovered events
        discoveredEvents.forEach(event => {
            functionSummary[event.functionName] = (functionSummary[event.functionName] || 0) + 1
        })
        totalEvents = discoveredEvents.length

        console.log(`\n📈 Contract event indexing complete!`)
        console.log(`🎯 Found ${discoveredEvents.length} contract events`)
        console.log(`📊 Total transactions processed: ${totalProcessed}`)

        console.log(`📊 Events by function:`)
        for (const [functionName, count] of Object.entries(functionSummary)) {
            console.log(`   ${functionName}: ${count}`)
        }

        // Complete the indexer run
        if (runId) {
            await completeIndexerRun(runId, currentBlock, {
                totalEventsProcessed: totalEvents,
                totalTransactionsProcessed: totalProcessed,
                eventsByFunction: functionSummary,
            })
        }

        // Close database connection
        await closeConnection()
        console.log('🔌 Database connection closed')

    } catch (error) {
        console.error('❌ Error during indexing:', error)
        
        // Mark the run as failed
        if (runId) {
            try {
                await failIndexerRun(runId, error instanceof Error ? error.message : String(error))
            } catch (failError) {
                console.error('❌ Error marking run as failed:', failError)
            }
        }
        
        // Ensure database connection is closed even on error
        try {
            await closeConnection()
        } catch (closeError) {
            console.error('❌ Error closing database connection:', closeError)
        }
    }
}

// Run the indexing
indexContractEvents().catch(console.error) 
