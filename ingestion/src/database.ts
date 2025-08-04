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
  console.log('Timestamp conversion:', { original: eventData.blockTimestamp, converted: mysqlTimestamp });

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
