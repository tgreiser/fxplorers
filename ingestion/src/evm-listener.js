import { http, createPublicClient, parseAbiItem, stringify } from 'viem'
import { mainnet } from 'viem/chains'

const client = createPublicClient({
  chain: mainnet,
  transport: http(),
})

const event = parseAbiItem(
  'event NameRegistered(string name,bytes32 indexed label,address indexed owner,uint256 cost,uint256 expires)',
)

async function main() {
  try {
    console.log('Fetching event logs...')
    
    // Get initial event logs (last 20 blocks)
    const blockNumber = await client.getBlockNumber()
    const logs = await client.getLogs({
      event,
      fromBlock: blockNumber - 20n,
      toBlock: blockNumber,
    })
    
    console.log(`Logs for NameRegistered from block ${blockNumber - 20n} to ${blockNumber}:`)
    console.log(stringify(logs, null, 2))
    
    // Watch for new event logs
    console.log('\nWatching for new event logs...')
    client.watchEvent({
      event,
      onLogs: async (logs) => {
        console.log(`\nNew logs for NameRegistered at block ${logs[0].blockNumber}:`)
        console.log(stringify(logs, null, 2))
        const alert = {
          type: 'LARGE_SWAP',
          token: 'ETH',
          from_address: logs[0].args.from,
          to_address: logs[0].args.to,
          amount: logs[0].args.amount,
          transaction_hash: logs[0].transactionHash,
          block_number: logs[0].blockNumber,
          timestamp: logs[0].timestamp,
          sent_to_discord: false,
          created_at: Date.now(),
        }
        await db.createAlert(alert);
      },
    })
    
  } catch (error) {
    console.error('Error:', error)
  }
}

main() 