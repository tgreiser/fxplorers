# Indexer Tracking System

The indexer tracking system allows both the FXHash and Contract indexers to save their progress and resume from where they left off. It also tracks detailed statistics about each indexing run.

## Features

- **Resume Capability**: Both indexers automatically resume from the last processed block
- **Progress Tracking**: Real-time updates of processing progress
- **Statistics**: Detailed stats for each indexing run including:
  - Total events processed
  - Total transactions processed
  - Events by function type
  - Processing duration
  - Success/failure status
- **Error Handling**: Failed runs are marked and can be retried
- **Configuration Tracking**: Each run records the configuration used

## Database Schema

### `indexer_runs` Table

```sql
CREATE TABLE indexer_runs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    indexer_type ENUM('fxhash', 'contract') NOT NULL,
    start_block BIGINT NOT NULL,
    end_block BIGINT NULL,
    last_processed_block BIGINT NOT NULL,
    
    -- Statistics
    total_events_processed INT DEFAULT 0,
    total_transactions_processed INT DEFAULT 0,
    events_by_function JSON NULL,
    
    -- Status and timing
    status ENUM('running', 'completed', 'failed', 'interrupted') DEFAULT 'running',
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP NULL,
    duration_seconds INT NULL,
    
    -- Error tracking
    error_message TEXT NULL,
    retry_count INT DEFAULT 0,
    
    -- Configuration used
    batch_size INT NOT NULL,
    rpc_delay_ms INT NOT NULL,
    batch_delay_ms INT NOT NULL,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

## Usage

### Running Indexers

Both indexers now automatically use the tracking system:

```bash
# Run FXHash indexer (will resume from last processed block)
npm run index-projects

# Run Contract indexer (will resume from last processed block)
npm run index-contracts

# Run Contract indexer for specific project
npm run index-contract-by-id
```

### Viewing Statistics

To view the statistics of recent indexer runs:

```bash
npm run stats
```

This will display:
- Recent runs for both indexers
- Status of each run (running, completed, failed)
- Processing statistics
- Duration and timing information
- Last processed block for each indexer

### Example Output

```
📊 Indexer Run Statistics
========================

🔍 FXHash Indexer Runs:
=======================

   Run #1 (ID: 3):
   ├─ Status: completed
   ├─ Started: 12/15/2024, 2:30:15 PM
   ├─ Completed: 12/15/2024, 2:35:22 PM
   ├─ Duration: 5m 7s
   ├─ Blocks: 32305810 → 32310000 (32310000)
   ├─ Events: 11
   └─ Transactions: 15

📋 Contract Indexer Runs:
=========================

   Run #1 (ID: 4):
   ├─ Status: completed
   ├─ Started: 12/15/2024, 2:40:00 PM
   ├─ Completed: 12/15/2024, 3:15:30 PM
   ├─ Duration: 35m 30s
   ├─ Blocks: 32305810 → 32310000 (32310000)
   ├─ Events: 1250
   └─ Transactions: 890

📈 Summary:
==========
🔍 FXHash Indexer: Last completed at block 32310000
📋 Contract Indexer: Last completed at block 32310000
```

## How It Works

1. **Start**: When an indexer starts, it queries the database for the last completed run and gets the `last_processed_block`
2. **Create Run**: A new indexer run record is created with status 'running'
3. **Progress Updates**: As the indexer processes blocks, it updates the `last_processed_block` and statistics
4. **Completion**: When finished, the run is marked as 'completed' with final statistics
5. **Error Handling**: If an error occurs, the run is marked as 'failed' with the error message

## Benefits

- **No Duplicate Processing**: Indexers never reprocess the same blocks
- **Incremental Updates**: Only new blocks since the last run are processed
- **Monitoring**: Easy to track progress and performance
- **Debugging**: Failed runs are logged with error details
- **Efficiency**: Reduces RPC calls and processing time

## Configuration

The tracking system automatically records the configuration used for each run:
- `batch_size`: Number of blocks processed in each batch
- `rpc_delay_ms`: Delay between RPC calls
- `batch_delay_ms`: Delay between batches

This allows you to compare performance across different configurations.

## Troubleshooting

### Failed Runs

If an indexer run fails, check the `error_message` field in the database:

```sql
SELECT id, status, error_message, started_at 
FROM indexer_runs 
WHERE status = 'failed' 
ORDER BY started_at DESC;
```

### Manual Reset

To reset an indexer to start from a specific block, you can manually update the database:

```sql
-- Reset FXHash indexer to start from block 32305810
UPDATE indexer_runs 
SET status = 'failed', error_message = 'Manual reset' 
WHERE indexer_type = 'fxhash' AND status = 'running';
```

The next run will automatically start from the last completed run's `last_processed_block`.
