import mysql from 'mysql2/promise'
import { DatabaseConfig } from '../../shared/types/index.js'

// Database connection pool
let pool: mysql.Pool | null = null

export function getDatabaseConfig(): DatabaseConfig {
  return {
    host: process.env.MYSQL_HOST || 'localhost',
    port: parseInt(process.env.MYSQL_PORT || '3306'),
    database: process.env.MYSQL_DATABASE || 'fxplorers',
    user: process.env.MYSQL_USER || 'fxplorers',
    password: process.env.MYSQL_PASSWORD || 'fxplorers',
  }
}

export async function getConnection(): Promise<mysql.Pool> {
  if (!pool) {
    const config = getDatabaseConfig()
    pool = mysql.createPool({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      database: config.database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    })

    // Test the connection
    try {
      const connection = await pool.getConnection()
      console.log('✅ Database connection established')
      connection.release()
    } catch (error) {
      console.error('❌ Database connection failed:', error)
      throw error
    }
  }

  return pool
}

export async function closeConnection(): Promise<void> {
  if (pool) {
    await pool.end()
    pool = null
    console.log('🔌 Database connection closed')
  }
}

// Helper function to insert a project
export async function insertProject(projectData: {
  projectId: bigint
  projectTokenAddress: string
  creatorTokenAddress: string
  creatorAddress: string
  name: string
  blockNumber: string
  transactionHash: string
  tokenName?: string
  tokenSymbol?: string
  baseUri?: string
  mintFee?: string
  contractUri?: string
  publicTradingTime?: string
}): Promise<number> {
  const pool = await getConnection()
  
  const query = `
    INSERT INTO projects (
      project_id, project_token_address, creator_token_address, creator_address,
      name, block_number, transaction_hash, token_name, token_symbol,
      base_uri, mint_fee, contract_uri, public_trading_time
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      name = VALUES(name),
      block_number = VALUES(block_number),
      transaction_hash = VALUES(transaction_hash),
      token_name = VALUES(token_name),
      token_symbol = VALUES(token_symbol),
      base_uri = VALUES(base_uri),
      mint_fee = VALUES(mint_fee),
      contract_uri = VALUES(contract_uri),
      public_trading_time = VALUES(public_trading_time),
      updated_at = CURRENT_TIMESTAMP
  `

  const values = [
    projectData.projectId,
    projectData.projectTokenAddress,
    projectData.creatorTokenAddress,
    projectData.creatorAddress,
    projectData.name,
    projectData.blockNumber,
    projectData.transactionHash,
    projectData.tokenName,
    projectData.tokenSymbol,
    projectData.baseUri,
    projectData.mintFee,
    projectData.contractUri,
    projectData.publicTradingTime,
  ]

  try {
    const [result] = await pool.execute(query, values)
    const insertResult = result as mysql.ResultSetHeader
    
    if (insertResult.insertId) {
      console.log(`✅ Project inserted with ID: ${insertResult.insertId}`)
      return insertResult.insertId
    } else {
      console.log(`✅ Project updated`)
      return 0 // Updated existing record
    }
  } catch (error) {
    console.error('❌ Error inserting project:', error)
    throw error
  }
}

// Helper function to check if a project already exists
export async function projectExists(projectTokenAddress: string): Promise<boolean> {
  const pool = await getConnection()
  
  const query = 'SELECT id FROM projects WHERE project_token_address = ?'
  
  try {
    const [rows] = await pool.execute(query, [projectTokenAddress])
    return (rows as any[]).length > 0
  } catch (error) {
    console.error('❌ Error checking project existence:', error)
    throw error
  }
}

// Helper function to get project count
export async function getProjectCount(): Promise<number> {
  const pool = await getConnection()
  
  try {
    const [rows] = await pool.execute('SELECT COUNT(*) as count FROM projects')
    const result = rows as any[]
    return result[0]?.count || 0
  } catch (error) {
    console.error('❌ Error getting project count:', error)
    throw error
  }
}

// Helper function to insert a contract event
export async function insertContractEvent(eventData: {
  contractAddress: string
  functionName: string
  transactionHash: string
  blockNumber: string
  blockTimestamp: string
  from: string
  to?: string
  tokenId?: string
  gasUsed?: string
  gasPrice?: string
}): Promise<number> {
  const pool = await getConnection()
  
  const query = `
    INSERT INTO contract_events (
      contract_address, function_name, transaction_hash, block_number, block_timestamp,
      from_address, to_address, token_id, gas_used, gas_price
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      block_timestamp = VALUES(block_timestamp),
      gas_used = VALUES(gas_used),
      gas_price = VALUES(gas_price),
      updated_at = CURRENT_TIMESTAMP
  `

  // Convert timestamp to MySQL format
  const timestamp = Number(eventData.blockTimestamp)
  const date = new Date(timestamp * 1000) // Convert seconds to milliseconds
  const mysqlTimestamp = date.toISOString().slice(0, 19).replace('T', ' ')
  
  const values = [
    eventData.contractAddress,
    eventData.functionName,
    eventData.transactionHash,
    eventData.blockNumber,
    mysqlTimestamp,
    eventData.from,
    eventData.to,
    eventData.tokenId,
    eventData.gasUsed,
    eventData.gasPrice,
  ]

  try {
    const [result] = await pool.execute(query, values)
    const insertResult = result as any
    
    if (insertResult.insertId) {
      return insertResult.insertId
    } else {
      return 0
    }
  } catch (error) {
    console.error('❌ Error inserting contract event:', error)
    throw error
  }
}

// Helper function to batch insert contract events for better performance
export async function batchInsertContractEvents(events: Array<{
  contractAddress: string
  functionName: string
  transactionHash: string
  blockNumber: string
  blockTimestamp: string
  from: string
  to?: string
  tokenId?: string
  gasUsed?: string
  gasPrice?: string
}>): Promise<number> {
  if (events.length === 0) return 0
  
  const pool = await getConnection()
  
  const query = `
    INSERT INTO contract_events (
      contract_address, function_name, transaction_hash, block_number, block_timestamp,
      from_address, to_address, token_id, gas_used, gas_price
    ) VALUES ${events.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}
    ON DUPLICATE KEY UPDATE
      block_timestamp = VALUES(block_timestamp),
      gas_used = VALUES(gas_used),
      gas_price = VALUES(gas_price),
      updated_at = CURRENT_TIMESTAMP
  `

  const values = events.flatMap(event => {
    // Convert timestamp to MySQL format
    const timestamp = Number(event.blockTimestamp)
    const date = new Date(timestamp * 1000) // Convert seconds to milliseconds
    const mysqlTimestamp = date.toISOString().slice(0, 19).replace('T', ' ')
    
    return [
      event.contractAddress,
      event.functionName,
      event.transactionHash,
      event.blockNumber,
      mysqlTimestamp,
      event.from,
      event.to,
      event.tokenId,
      event.gasUsed,
      event.gasPrice,
    ]
  })

  try {
    const [result] = await pool.execute(query, values)
    const insertResult = result as any
    return insertResult.affectedRows || 0
  } catch (error) {
    console.error('❌ Error batch inserting contract events:', error)
    throw error
  }
}

// Indexer run management functions

// Create a new indexer run
export async function createIndexerRun(runData: {
  indexerType: 'fxhash' | 'contract'
  startBlock: bigint
  batchSize: number
  rpcDelayMs: number
  batchDelayMs: number
}): Promise<number> {
  const pool = await getConnection()
  
  const query = `
    INSERT INTO indexer_runs (
      indexer_type, start_block, last_processed_block, batch_size, rpc_delay_ms, batch_delay_ms
    ) VALUES (?, ?, ?, ?, ?, ?)
  `

  const values = [
    runData.indexerType,
    runData.startBlock.toString(),
    runData.startBlock.toString(), // Initially same as start block
    runData.batchSize,
    runData.rpcDelayMs,
    runData.batchDelayMs,
  ]

  try {
    const [result] = await pool.execute(query, values)
    const insertResult = result as mysql.ResultSetHeader
    console.log(`✅ Created indexer run with ID: ${insertResult.insertId}`)
    return insertResult.insertId
  } catch (error) {
    console.error('❌ Error creating indexer run:', error)
    throw error
  }
}

// Update indexer run progress
export async function updateIndexerRunProgress(runId: number, updateData: {
  lastProcessedBlock: bigint
  totalEventsProcessed?: number
  totalTransactionsProcessed?: number
  eventsByFunction?: Record<string, number>
}): Promise<void> {
  const pool = await getConnection()
  
  const query = `
    UPDATE indexer_runs 
    SET last_processed_block = ?, 
        total_events_processed = COALESCE(?, total_events_processed),
        total_transactions_processed = COALESCE(?, total_transactions_processed),
        events_by_function = COALESCE(?, events_by_function),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `

  const values = [
    updateData.lastProcessedBlock.toString(),
    updateData.totalEventsProcessed,
    updateData.totalTransactionsProcessed,
    updateData.eventsByFunction ? JSON.stringify(updateData.eventsByFunction) : null,
    runId,
  ]

  try {
    await pool.execute(query, values)
  } catch (error) {
    console.error('❌ Error updating indexer run progress:', error)
    throw error
  }
}

// Complete an indexer run
export async function completeIndexerRun(runId: number, endBlock: bigint, finalStats: {
  totalEventsProcessed: number
  totalTransactionsProcessed: number
  eventsByFunction: Record<string, number>
}): Promise<void> {
  const pool = await getConnection()
  
  const query = `
    UPDATE indexer_runs 
    SET end_block = ?,
        last_processed_block = ?,
        total_events_processed = ?,
        total_transactions_processed = ?,
        events_by_function = ?,
        status = 'completed',
        completed_at = CURRENT_TIMESTAMP,
        duration_seconds = TIMESTAMPDIFF(SECOND, started_at, CURRENT_TIMESTAMP),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `

  const values = [
    endBlock.toString(),
    endBlock.toString(),
    finalStats.totalEventsProcessed,
    finalStats.totalTransactionsProcessed,
    JSON.stringify(finalStats.eventsByFunction),
    runId,
  ]

  try {
    await pool.execute(query, values)
    console.log(`✅ Completed indexer run ${runId}`)
  } catch (error) {
    console.error('❌ Error completing indexer run:', error)
    throw error
  }
}

// Mark an indexer run as failed
export async function failIndexerRun(runId: number, errorMessage: string): Promise<void> {
  const pool = await getConnection()
  
  const query = `
    UPDATE indexer_runs 
    SET status = 'failed',
        error_message = ?,
        completed_at = CURRENT_TIMESTAMP,
        duration_seconds = TIMESTAMPDIFF(SECOND, started_at, CURRENT_TIMESTAMP),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `

  try {
    await pool.execute(query, [errorMessage, runId])
    console.log(`❌ Marked indexer run ${runId} as failed`)
  } catch (error) {
    console.error('❌ Error marking indexer run as failed:', error)
    throw error
  }
}

// Get the last processed block for an indexer type
export async function getLastProcessedBlock(indexerType: 'fxhash' | 'contract'): Promise<bigint> {
  const pool = await getConnection()
  
  const query = `
    SELECT last_processed_block 
    FROM indexer_runs 
    WHERE indexer_type = ? AND status = 'completed'
    ORDER BY completed_at DESC 
    LIMIT 1
  `

  try {
    const [rows] = await pool.execute(query, [indexerType])
    const result = rows as any[]
    
    if (result.length > 0) {
      return BigInt(result[0].last_processed_block)
    }
    
    // If no completed runs found, return 0 or a default start block
    return indexerType === 'fxhash' ? 32305810n : 32305810n // Default start blocks
  } catch (error) {
    console.error('❌ Error getting last processed block:', error)
    throw error
  }
}

// Get indexer run statistics
export async function getIndexerRunStats(indexerType: 'fxhash' | 'contract', limit: number = 10): Promise<Array<{
  id: number
  startBlock: bigint
  endBlock: bigint | null
  lastProcessedBlock: bigint
  totalEventsProcessed: number
  totalTransactionsProcessed: number
  status: string
  startedAt: Date
  completedAt: Date | null
  durationSeconds: number | null
}>> {
  const pool = await getConnection()
  
  const query = `
    SELECT id, start_block, end_block, last_processed_block, 
           total_events_processed, total_transactions_processed, status,
           started_at, completed_at, duration_seconds
    FROM indexer_runs 
    WHERE indexer_type = ?
    ORDER BY started_at DESC 
    LIMIT ?
  `

  try {
    const [rows] = await pool.execute(query, [indexerType, limit])
    const result = rows as any[]
    
    return result.map(row => ({
      id: row.id,
      startBlock: BigInt(row.start_block),
      endBlock: row.end_block ? BigInt(row.end_block) : null,
      lastProcessedBlock: BigInt(row.last_processed_block),
      totalEventsProcessed: row.total_events_processed || 0,
      totalTransactionsProcessed: row.total_transactions_processed || 0,
      status: row.status,
      startedAt: row.started_at,
      completedAt: row.completed_at,
      durationSeconds: row.duration_seconds,
    }))
  } catch (error) {
    console.error('❌ Error getting indexer run stats:', error)
    throw error
  }
}
