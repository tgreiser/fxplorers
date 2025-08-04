# FXplorers Ingestion Service

This service indexes FXhash projects and their contract events on the Base blockchain.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Set up environment variables in `.env`:
```env
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_DATABASE=fxplorers
MYSQL_USER=fxplorers
MYSQL_PASSWORD=fxplorers
```

3. Initialize the database:
```bash
# Run the init.sql script in your MySQL database
mysql -u fxplorers -p fxplorers < ../init-db/init.sql
```

## Usage

### Index Projects
First, run the project indexer to discover and index all FXhash projects:

```bash
npm run index-projects
```

This will:
- Scan the FXhash factory contract for `launchTokenAndCreateProject` calls
- Extract project token addresses and metadata
- Store project information in the `projects` table

### Index Contract Events
After indexing projects, run the contract indexer to track specific function calls:

```bash
npm run index-contracts
```

This will:
- Get all project token addresses from the database
- Scan each contract for the following function calls:
  - `evolve` - Evolve a token
  - `evolveWithEveryone` - Evolve with everyone permission
  - `lockMetadata` - Lock token metadata
  - `batchMint` - Batch mint tokens
  - `regenerate` - Regenerate a token
  - `liquidate` - Liquidate a token
  - `batchLiquidate` - Batch liquidate tokens
- Store event data in the `contract_events` table

## Database Schema

### Projects Table
Stores information about discovered FXhash projects:
- `project_id` - Unique project identifier
- `project_token_address` - ERC-721 contract address
- `creator_token_address` - Creator token contract address
- `creator_address` - Project creator wallet
- `name` - Project name
- `token_name` - Token name
- `token_symbol` - Token symbol
- And more metadata fields...

### Contract Events Table
Stores specific function calls on project contracts:
- `contract_address` - The contract that was called
- `function_name` - Name of the function called
- `transaction_hash` - Transaction hash
- `block_number` - Block number
- `block_timestamp` - Block timestamp
- `from_address` - Caller address
- `to_address` - Recipient address (for mint/evolve functions)
- `parent_id` - Parent token ID (for evolve functions)
- `token_id` - Token ID involved
- `new_token_id` - New token ID created
- `amount` - Amount parameter
- `permission` - Permission level (for lockMetadata)
- `mint_price` - Mint price (for liquidate events)
- `gas_used` - Gas used
- `gas_price` - Gas price

## Monitoring

The indexers provide detailed logging:
- Progress updates during scanning
- Summary of discovered events
- Error handling and retry logic
- Database connection management

## Configuration

Key configuration options in the indexers:
- `BATCH_SIZE` - Number of blocks to scan at once (default: 2000)
- `START_BLOCK` - Starting block number for scanning
- `SMART_SCANNING` - Skip blocks with no activity

## Troubleshooting

1. **Database Connection Issues**: Check your `.env` file and MySQL server status
2. **RPC Rate Limiting**: The indexers include delays between requests to avoid rate limits
3. **Missing Projects**: Ensure the project indexer runs before the contract indexer
4. **Function Signature Errors**: Verify the ABI matches the actual contract functions 
