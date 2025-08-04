# RPC Rate Limiting Optimizations

This document outlines the optimizations implemented to avoid RPC rate limiting and improve indexing performance.

## 🚀 Key Optimizations

### 1. **Smart Block Range Scanning**
- **Individual Start Blocks**: Each contract starts scanning from its own `block_number` (when the project was created)
- **No Redundant Scanning**: Avoids scanning blocks before a contract existed
- **Efficient Progress Tracking**: Progress calculated per contract, not globally

### 2. **Reduced Batch Sizes**
- **Block Batch Size**: Reduced from 2000 to 1000 blocks per RPC call
- **Processing Batch Size**: Reduced from 10 to 5 transactions per batch
- **Smaller chunks** = Less likely to hit rate limits

### 3. **Rate Limiting Delays**
- **RPC Delay**: 200ms between individual RPC calls
- **Batch Delay**: 500ms between block batches
- **Configurable**: All delays can be adjusted in `SCAN_CONFIG`

### 4. **Retry Logic with Exponential Backoff**
- **Retry Attempts**: 3 attempts for failed RPC calls
- **Retry Delay**: 1000ms between retry attempts
- **Graceful Degradation**: Continues processing even if some calls fail

### 5. **Reduced Logging**
- **Minimal Console Output**: Removed verbose logging for database inserts
- **Progress Updates**: Only show progress every batch
- **Error Logging**: Only log actual errors, not expected failures

### 6. **Database Optimizations**
- **Batch Inserts**: Added `batchInsertContractEvents` for bulk database operations
- **Reduced Database Calls**: Process multiple events before committing
- **Efficient Queries**: Use indexed columns for faster lookups

## ⚙️ Configuration

```typescript
const SCAN_CONFIG = {
    BATCH_SIZE: 1000n,           // Blocks per RPC call
    RPC_DELAY_MS: 200,           // Delay between RPC calls
    BATCH_DELAY_MS: 500,         // Delay between batches
    MAX_CONCURRENT_REQUESTS: 3,  // Limit concurrent requests
    RETRY_ATTEMPTS: 3,           // Retry attempts for failed calls
    RETRY_DELAY_MS: 1000,        // Delay before retrying
}
```

## 📊 Performance Impact

### Before Optimizations:
- Large batch sizes (2000 blocks)
- No delays between calls
- No retry logic
- Verbose logging
- Sequential processing

### After Optimizations:
- Smaller, manageable batches (1000 blocks)
- Controlled delays to respect rate limits
- Robust retry logic
- Minimal logging overhead
- Smart start block detection

## 🎯 Expected Results

1. **Reduced Rate Limiting**: Fewer 429/503 errors from RPC providers
2. **Better Reliability**: Automatic retry on temporary failures
3. **Faster Processing**: No time wasted on blocks before contracts existed
4. **Lower Resource Usage**: Smaller memory footprint and fewer database connections
5. **Improved Monitoring**: Clear progress tracking per contract

## 🔧 Tuning Recommendations

### For High-Rate RPC Providers (Alchemy, Infura Pro):
```typescript
BATCH_SIZE: 2000n,
RPC_DELAY_MS: 100,
BATCH_DELAY_MS: 200,
```

### For Free/Public RPC Providers:
```typescript
BATCH_SIZE: 500n,
RPC_DELAY_MS: 500,
BATCH_DELAY_MS: 1000,
```

### For Very Conservative Rate Limiting:
```typescript
BATCH_SIZE: 100n,
RPC_DELAY_MS: 1000,
BATCH_DELAY_MS: 2000,
```

## 🚨 Monitoring

Watch for these indicators:
- **High retry rates**: Increase delays
- **Frequent timeouts**: Reduce batch sizes
- **Memory usage**: Monitor for memory leaks
- **Database performance**: Check for slow queries

## 🔄 Future Optimizations

1. **Parallel Processing**: Process multiple contracts simultaneously
2. **Caching**: Cache frequently accessed data
3. **Incremental Updates**: Only scan new blocks since last run
4. **WebSocket Streaming**: Use real-time event streaming when available
5. **Multiple RPC Providers**: Fallback to different providers on failure 
