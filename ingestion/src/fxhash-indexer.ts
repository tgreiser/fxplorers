import { http, createPublicClient, parseAbiItem, Address, decodeFunctionData, decodeEventLog } from 'viem'
import { base } from 'viem/chains'
import { insertProject, getConnection, closeConnection, getProjectCount } from './database.js'
import dotenv from 'dotenv'

// Load environment variables
dotenv.config()

// Contract address and ABI for the factory contract
const FACTORY_CONTRACT_ADDRESS = '0x0612ec1a199617a5b3df627755a34f69469aea25' as Address

// Complete ABI for the factory contract
const FACTORY_ABI = [{ "inputs": [{ "internalType": "address", "name": "_owner", "type": "address" }, { "internalType": "address", "name": "_fxToken", "type": "address" }, { "internalType": "address", "name": "_weth", "type": "address" }, { "internalType": "address", "name": "_admin", "type": "address" }, { "internalType": "address", "name": "_renderer", "type": "address" }, { "internalType": "address", "name": "_tokenLaunchpad", "type": "address" }, { "internalType": "address", "name": "_versionManager", "type": "address" }], "stateMutability": "nonpayable", "type": "constructor" }, { "inputs": [], "name": "EnforcedPause", "type": "error" }, { "inputs": [], "name": "ExpectedPause", "type": "error" }, { "inputs": [{ "internalType": "address", "name": "owner", "type": "address" }], "name": "OwnableInvalidOwner", "type": "error" }, { "inputs": [{ "internalType": "address", "name": "account", "type": "address" }], "name": "OwnableUnauthorizedAccount", "type": "error" }, { "inputs": [], "name": "ProjectFactory__NotCreator", "type": "error" }, { "inputs": [], "name": "ProjectFactory__ZeroAddress", "type": "error" }, { "inputs": [{ "internalType": "address", "name": "token", "type": "address" }], "name": "SafeERC20FailedOperation", "type": "error" }, { "inputs": [{ "internalType": "bytes4", "name": "selector", "type": "bytes4" }], "name": "SelectorNotPausedError", "type": "error" }, { "inputs": [{ "internalType": "bytes4", "name": "selector", "type": "bytes4" }], "name": "SelectorPausedError", "type": "error" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "address", "name": "oldAdmin", "type": "address" }, { "indexed": true, "internalType": "address", "name": "newAdmin", "type": "address" }], "name": "AdminUpdated", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "address", "name": "previousOwner", "type": "address" }, { "indexed": true, "internalType": "address", "name": "newOwner", "type": "address" }], "name": "OwnershipTransferred", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": false, "internalType": "address", "name": "account", "type": "address" }], "name": "Paused", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "uint256", "name": "projectId", "type": "uint256" }, { "indexed": true, "internalType": "address", "name": "projectToken", "type": "address" }, { "indexed": true, "internalType": "address", "name": "creatorToken", "type": "address" }, { "indexed": false, "internalType": "address", "name": "creator", "type": "address" }, { "indexed": false, "internalType": "string", "name": "name", "type": "string" }], "name": "ProjectCreated", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "address", "name": "oldRenderer", "type": "address" }, { "indexed": true, "internalType": "address", "name": "newRenderer", "type": "address" }], "name": "RendererUpdated", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "bytes4", "name": "selector", "type": "bytes4" }], "name": "SelectorPaused", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "bytes4", "name": "selector", "type": "bytes4" }], "name": "SelectorUnpaused", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "address", "name": "oldTokenLaunchpad", "type": "address" }, { "indexed": true, "internalType": "address", "name": "newTokenLaunchpad", "type": "address" }], "name": "TokenLaunchpadUpdated", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": false, "internalType": "address", "name": "account", "type": "address" }], "name": "Unpaused", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "address", "name": "oldVersionManager", "type": "address" }, { "indexed": true, "internalType": "address", "name": "newVersionManager", "type": "address" }], "name": "VersionManagerUpdated", "type": "event" }, { "inputs": [], "name": "admin", "outputs": [{ "internalType": "address", "name": "", "type": "address" }], "stateMutability": "view", "type": "function" }, { "inputs": [{ "internalType": "string", "name": "_name", "type": "string" }, { "internalType": "string", "name": "_symbol", "type": "string" }, { "internalType": "address", "name": "_creatorToken", "type": "address" }, { "internalType": "address", "name": "_owner", "type": "address" }, { "internalType": "string", "name": "_baseURI", "type": "string" }, { "components": [{ "internalType": "uint256", "name": "price", "type": "uint256" }, { "internalType": "uint256", "name": "maxSupply", "type": "uint256" }], "internalType": "struct IProjectToken.MintInfo", "name": "_mintInfo", "type": "tuple" }, { "internalType": "uint256[]", "name": "_tagIds", "type": "uint256[]" }, { "internalType": "uint256", "name": "_mintFee", "type": "uint256" }], "name": "createProject", "outputs": [{ "internalType": "address", "name": "projectToken", "type": "address" }], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [], "name": "fxToken", "outputs": [{ "internalType": "address", "name": "", "type": "address" }], "stateMutability": "view", "type": "function" }, { "inputs": [{ "internalType": "string", "name": "_name", "type": "string" }, { "internalType": "string", "name": "_symbol", "type": "string" }, { "internalType": "address", "name": "_owner", "type": "address" }, { "internalType": "string", "name": "_baseURI", "type": "string" }, { "components": [{ "internalType": "uint256", "name": "price", "type": "uint256" }, { "internalType": "uint256", "name": "maxSupply", "type": "uint256" }], "internalType": "struct IProjectToken.MintInfo", "name": "_mintInfo", "type": "tuple" }, { "internalType": "uint256[]", "name": "_tagIds", "type": "uint256[]" }, { "internalType": "uint256", "name": "_fxAmount", "type": "uint256" }, { "internalType": "uint256", "name": "_mintFee", "type": "uint256" }, { "internalType": "string", "name": "_contractURI", "type": "string" }, { "internalType": "uint256", "name": "_publicTradingTime", "type": "uint256" }], "name": "launchTokenAndCreateProject", "outputs": [{ "internalType": "address", "name": "projectToken", "type": "address" }, { "internalType": "address", "name": "creatorToken", "type": "address" }], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [], "name": "owner", "outputs": [{ "internalType": "address", "name": "", "type": "address" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "pause", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [{ "internalType": "bytes4", "name": "_selector", "type": "bytes4" }], "name": "pauseSelector", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [], "name": "paused", "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }], "stateMutability": "view", "type": "function" }, { "inputs": [{ "internalType": "bytes4", "name": "", "type": "bytes4" }], "name": "pausedSelectors", "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "projectId", "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }], "stateMutability": "view", "type": "function" }, { "inputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }], "name": "projects", "outputs": [{ "internalType": "address", "name": "", "type": "address" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "renderer", "outputs": [{ "internalType": "address", "name": "", "type": "address" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "renounceOwnership", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [{ "internalType": "address", "name": "_admin", "type": "address" }], "name": "setAdmin", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [{ "internalType": "address", "name": "_renderer", "type": "address" }], "name": "setRenderer", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [{ "internalType": "address", "name": "_tokenLaunchpad", "type": "address" }], "name": "setTokenLaunchpad", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [{ "internalType": "address", "name": "_versionManager", "type": "address" }], "name": "setVersionManager", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [], "name": "tokenLaunchpad", "outputs": [{ "internalType": "address", "name": "", "type": "address" }], "stateMutability": "view", "type": "function" }, { "inputs": [{ "internalType": "address", "name": "newOwner", "type": "address" }], "name": "transferOwnership", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [], "name": "unpause", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [{ "internalType": "bytes4", "name": "_selector", "type": "bytes4" }], "name": "unpauseSelector", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [], "name": "versionManager", "outputs": [{ "internalType": "address", "name": "", "type": "address" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "weth", "outputs": [{ "internalType": "address", "name": "", "type": "address" }], "stateMutability": "view", "type": "function" }
] as const

// ProjectCreated event that contains the contract addresses
const PROJECT_CREATED_EVENT = parseAbiItem('event ProjectCreated(uint256 indexed projectId, address indexed projectToken, address indexed creatorToken, address creator, string name)')

// Create client for Base chain
const client = createPublicClient({
    chain: base,
    transport: http(),
})

// Store for discovered ERC-721 contracts
const discoveredContracts: Array<{
    projectToken: Address
    creatorToken: Address
    blockNumber: bigint
    transactionHash: string
    owner?: Address
    tokenName?: string
    tokenSymbol?: string
    baseURI?: string
    mintFee?: bigint
    contractURI?: string
    publicTradingTime?: bigint
    projectId?: bigint
}> = []

// Configuration for efficient scanning
const SCAN_CONFIG = {
    // How many blocks to scan at once (RPC limit is usually 2000)
    BATCH_SIZE: 2000n,
    // Start from the known block where transactions begin
    START_BLOCK: 32305810n,
    // Whether to use smart scanning (skip blocks with no activity)
    SMART_SCANNING: true,
} as const

async function findContractAddressesFromLogs(receipt: any, factoryAddress: string): Promise<{ projectId: bigint, projectToken: Address, creatorToken: Address } | undefined> {
    // Look for ProjectCreated event in factory logs
    for (const log of receipt.logs) {
        if (log.address.toLowerCase() === factoryAddress.toLowerCase()) {
            try {
                const decoded = decodeEventLog({
                    abi: [PROJECT_CREATED_EVENT],
                    data: log.data,
                    topics: log.topics,
                })

                if (decoded.eventName === 'ProjectCreated') {
                    return {
                        projectId: decoded.args.projectId as bigint,
                        projectToken: decoded.args.projectToken as Address,
                        creatorToken: decoded.args.creatorToken as Address
                    }
                }
            } catch (e) {
                // Continue to next log
                continue
            }
        }
    }

    return undefined
}

async function scanBlockRange(fromBlock: bigint, toBlock: bigint): Promise<number> {
    console.log(`🔍 Scanning blocks ${fromBlock} to ${toBlock}...`)

    try {
        // Get all logs for the factory contract in this range
        const logs = await client.getLogs({
            address: FACTORY_CONTRACT_ADDRESS,
            fromBlock,
            toBlock,
        })

        console.log(`📊 Found ${logs.length} logs in this range`)

        if (logs.length === 0) {
            return 0
        }

        // Process logs in batches to avoid overwhelming the RPC
        const BATCH_SIZE = 10
        let processedCount = 0

        for (let i = 0; i < logs.length; i += BATCH_SIZE) {
            const batch = logs.slice(i, i + BATCH_SIZE)

            // Process batch in parallel
            const promises = batch.map(async (log) => {
                try {
                    // Get the transaction details
                    const tx = await client.getTransaction({ hash: log.transactionHash })

                    if (tx && tx.input) {
                        // Check if this is the function we're interested in
                        const functionSignature = tx.input.slice(0, 10) // First 4 bytes + 0x
                        const targetSignature = '0x647c8327' // launchTokenAndCreateProject

                        if (functionSignature !== targetSignature) {
                            // Skip functions we don't care about
                            return 0
                        }

                        // Try to decode the function call
                        try {
                            const decoded = decodeFunctionData({
                                abi: FACTORY_ABI,
                                data: tx.input,
                            })
                            console.log('Decoded function:', decoded)

                            if (decoded.functionName === 'launchTokenAndCreateProject') {
                                console.log(`🎯 Found ${decoded.functionName} call in tx: ${log.transactionHash}`)

                                // Get transaction receipt to see if it was successful
                                const receipt = await client.getTransactionReceipt({ hash: log.transactionHash })

                                if (receipt.status === 'success') {
                                    // Extract the contract addresses from ProjectCreated event
                                    const contractAddresses = await findContractAddressesFromLogs(receipt, FACTORY_CONTRACT_ADDRESS)

                                    if (!contractAddresses) {
                                        console.log(`⚠️ Could not find ProjectCreated event for ${log.transactionHash}`)
                                        return 0
                                    }

                                    // Extract function parameters for launchTokenAndCreateProject
                                    const args = decoded.args
                                    const [tokenName, tokenSymbol, owner, baseURI, , , , mintFee, contractURI, publicTradingTime] = args



                                    // Save to database
                                    try {
                                        const projectId = await insertProject({
                                            projectId: '0', // We'll need to get this from the event
                                            projectTokenAddress: contractAddresses.projectToken,
                                            creatorTokenAddress: contractAddresses.creatorToken,
                                            creatorAddress: owner as Address,
                                            name: tokenName as string,
                                            blockNumber: log.blockNumber.toString(),
                                            transactionHash: log.transactionHash,
                                            tokenName: tokenName as string,
                                            tokenSymbol: tokenSymbol as string,
                                            baseUri: baseURI as string,
                                            mintFee: mintFee?.toString(),
                                            contractUri: contractURI as string,
                                            publicTradingTime: publicTradingTime?.toString(),
                                        })

                                        discoveredContracts.push({
                                            projectToken: contractAddresses.projectToken,
                                            creatorToken: contractAddresses.creatorToken,
                                            blockNumber: log.blockNumber,
                                            transactionHash: log.transactionHash,
                                            owner: owner as Address,
                                            tokenName: tokenName as string,
                                            tokenSymbol: tokenSymbol as string,
                                            baseURI: baseURI as string,
                                            mintFee: mintFee as bigint,
                                            contractURI: contractURI as string,
                                            publicTradingTime: publicTradingTime as bigint,
                                        })

                                        console.log(`✅ Successfully processed and saved transaction ${log.transactionHash}`)
                                        console.log(`   Project Token: ${contractAddresses.projectToken}`)
                                        console.log(`   Creator Token: ${contractAddresses.creatorToken}`)
                                        console.log(`   Token: ${tokenName} (${tokenSymbol})`)
                                        console.log(`   Owner: ${owner}`)
                                        console.log(`   Mint Fee: ${mintFee}`)
                                        console.log(`   Database ID: ${projectId}`)
                                    } catch (dbError) {
                                        console.error(`❌ Database error for transaction ${log.transactionHash}:`, dbError)
                                        // Continue processing other transactions
                                    }

                                    return 1
                                } else {
                                    console.log(`❌ Transaction ${log.transactionHash} failed`)
                                    return 0
                                }
                            }
                        } catch (decodeError) {
                            // This transaction is not a launchTokenAndCreateProject call
                            console.log('Decode error:', decodeError)
                            process.exit(0)
                            return 0
                        }
                    }
                    return 0
                } catch (error) {
                    console.log(`⚠️ Error processing log:`, error)
                    return 0
                }
            })

            const results = await Promise.all(promises)
            processedCount += results.reduce((sum: number, count: number) => sum + count, 0)

            // Small delay to avoid rate limiting
            if (i + BATCH_SIZE < logs.length) {
                await new Promise(resolve => setTimeout(resolve, 100))
            }
        }

        return processedCount

    } catch (error) {
        console.error(`❌ Error scanning blocks ${fromBlock} to ${toBlock}:`, error)
        return 0
    }
}

async function indexERC721Contracts() {
    console.log('🔍 Starting ERC-721 contract indexing...')
    console.log(`📋 Factory contract: ${FACTORY_CONTRACT_ADDRESS}`)
    console.log(`🌐 Chain: ${base.name} (${base.id})`)
    console.log(`⚙️ Configuration:`, SCAN_CONFIG)
    console.log(`🎯 Expected: ~11 transactions starting from block ${SCAN_CONFIG.START_BLOCK}`)

    // Initialize database connection
    try {
        await getConnection()
        const initialCount = await getProjectCount()
        console.log(`📊 Database initialized. Current projects in database: ${initialCount}`)
    } catch (error) {
        console.error('❌ Failed to initialize database:', error)
        process.exit(1)
    }

    try {
        // Get the latest block number
        const latestBlock = await client.getBlockNumber()
        console.log(`📦 Latest block: ${latestBlock}`)

        // Use the known starting block
        const startBlock = SCAN_CONFIG.START_BLOCK

        console.log(`🚀 Starting scan from block ${startBlock} to ${latestBlock}`)
        console.log(`📊 Total blocks to scan: ${latestBlock - startBlock}`)

        let totalProcessed = 0
        let currentBlock = startBlock

        // Scan in batches
        while (currentBlock < latestBlock) {
            const toBlock = currentBlock + SCAN_CONFIG.BATCH_SIZE > latestBlock
                ? latestBlock
                : currentBlock + SCAN_CONFIG.BATCH_SIZE

            const processed = await scanBlockRange(currentBlock, toBlock)
            totalProcessed += processed

            currentBlock = toBlock + 1n

            // Progress update
            const progress = ((currentBlock - startBlock) * 100n / (latestBlock - startBlock))
            console.log(`📈 Progress: ${progress}% (${currentBlock}/${latestBlock})`)
        }

        console.log(`\n📈 Indexing complete!`)
        console.log(`🎯 Found ${discoveredContracts.length} successful launchTokenAndCreateProject calls`)
        console.log(`📊 Total transactions processed: ${totalProcessed}`)

        // Get final database stats
        const finalCount = await getProjectCount()
        console.log(`📊 Database stats:`)
        console.log(`   Total projects in database: ${finalCount}`)
        console.log(`   New projects added this run: ${discoveredContracts.length}`)

        // Display results
        if (discoveredContracts.length > 0) {
            console.log('\n📋 Discovered contracts:')
            discoveredContracts.forEach((contract, index) => {
                console.log(`${index + 1}. Project Token: ${contract.projectToken}`)
                console.log(`   Token: ${contract.tokenName} (${contract.tokenSymbol})`)
                if (contract.mintFee) {
                    const multiplier = 10n ** 18n
                    const mintFeeEth = Number(contract.mintFee) / Number(multiplier)
                    console.log(`   Mint Fee: ${mintFeeEth} ETH`)
                }
                console.log('')
            })
        }

        // Save results to file
        const fs = await import('fs/promises')

        // Convert BigInt values to strings for JSON serialization
        const serializableContracts = discoveredContracts.map(contract => ({
            ...contract,
            blockNumber: contract.blockNumber.toString(),
            mintFee: contract.mintFee?.toString(),
            publicTradingTime: contract.publicTradingTime?.toString(),
        }))

        const results = {
            factoryContract: FACTORY_CONTRACT_ADDRESS,
            chain: base.name,
            chainId: base.id,
            totalFound: discoveredContracts.length,
            contracts: serializableContracts,
            scanConfig: {
                ...SCAN_CONFIG,
                BATCH_SIZE: SCAN_CONFIG.BATCH_SIZE.toString(),
                START_BLOCK: SCAN_CONFIG.START_BLOCK.toString(),
            },
            indexedAt: new Date().toISOString()
        }

        await fs.writeFile('erc721-contracts.json', JSON.stringify(results, null, 2))
        console.log('💾 Results saved to erc721-contracts.json')

        // Close database connection
        await closeConnection()
        console.log('🔌 Database connection closed')

    } catch (error) {
        console.error('❌ Error during indexing:', error)
        // Ensure database connection is closed even on error
        try {
            await closeConnection()
        } catch (closeError) {
            console.error('❌ Error closing database connection:', closeError)
        }
    }
}

// Run the indexing
indexERC721Contracts().catch(console.error)
