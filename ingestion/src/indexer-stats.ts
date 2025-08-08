import { getConnection, closeConnection, getIndexerRunStats } from './database.js'
import dotenv from 'dotenv'

// Load environment variables
dotenv.config()

async function displayIndexerStats() {
    console.log('📊 Indexer Run Statistics')
    console.log('========================\n')

    try {
        await getConnection()

        // Get stats for both indexers
        const fxhashStats = await getIndexerRunStats('fxhash', 5)
        const contractStats = await getIndexerRunStats('contract', 5)

        console.log('🔍 FXHash Indexer Runs:')
        console.log('=======================')
        if (fxhashStats.length === 0) {
            console.log('   No runs found')
        } else {
            fxhashStats.forEach((run, index) => {
                console.log(`\n   Run #${index + 1} (ID: ${run.id}):`)
                console.log(`   ├─ Status: ${run.status}`)
                console.log(`   ├─ Started: ${run.startedAt.toLocaleString()}`)
                if (run.completedAt) {
                    console.log(`   ├─ Completed: ${run.completedAt.toLocaleString()}`)
                    console.log(`   ├─ Duration: ${run.durationSeconds ? `${Math.round(run.durationSeconds / 60)}m ${run.durationSeconds % 60}s` : 'N/A'}`)
                }
                console.log(`   ├─ Blocks: ${run.startBlock} → ${run.lastProcessedBlock}${run.endBlock ? ` (${run.endBlock})` : ''}`)
                console.log(`   ├─ Events: ${run.totalEventsProcessed}`)
                console.log(`   └─ Transactions: ${run.totalTransactionsProcessed}`)
            })
        }

        console.log('\n📋 Contract Indexer Runs:')
        console.log('=========================')
        if (contractStats.length === 0) {
            console.log('   No runs found')
        } else {
            contractStats.forEach((run, index) => {
                console.log(`\n   Run #${index + 1} (ID: ${run.id}):`)
                console.log(`   ├─ Status: ${run.status}`)
                console.log(`   ├─ Started: ${run.startedAt.toLocaleString()}`)
                if (run.completedAt) {
                    console.log(`   ├─ Completed: ${run.completedAt.toLocaleString()}`)
                    console.log(`   ├─ Duration: ${run.durationSeconds ? `${Math.round(run.durationSeconds / 60)}m ${run.durationSeconds % 60}s` : 'N/A'}`)
                }
                console.log(`   ├─ Blocks: ${run.startBlock} → ${run.lastProcessedBlock}${run.endBlock ? ` (${run.endBlock})` : ''}`)
                console.log(`   ├─ Events: ${run.totalEventsProcessed}`)
                console.log(`   └─ Transactions: ${run.totalTransactionsProcessed}`)
            })
        }

        // Summary statistics
        console.log('\n📈 Summary:')
        console.log('==========')
        
        const fxhashCompleted = fxhashStats.filter(r => r.status === 'completed')
        const contractCompleted = contractStats.filter(r => r.status === 'completed')
        
        if (fxhashCompleted.length > 0) {
            const latestFxhash = fxhashCompleted[0]
            console.log(`🔍 FXHash Indexer: Last completed at block ${latestFxhash.lastProcessedBlock}`)
        }
        
        if (contractCompleted.length > 0) {
            const latestContract = contractCompleted[0]
            console.log(`📋 Contract Indexer: Last completed at block ${latestContract.lastProcessedBlock}`)
        }

        await closeConnection()
        console.log('\n✅ Statistics displayed successfully')

    } catch (error) {
        console.error('❌ Error displaying indexer stats:', error)
        try {
            await closeConnection()
        } catch (closeError) {
            console.error('❌ Error closing database connection:', closeError)
        }
    }
}

// Run the stats display
displayIndexerStats().catch(console.error)
