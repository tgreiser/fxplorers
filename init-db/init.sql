-- FXplorers Database Schema
-- Initialize the fxplorers database with tables for projects, mints, curators, and artists

USE fxplorers;

-- Artists table - wallets that create projects
CREATE TABLE artists (
    id INT AUTO_INCREMENT PRIMARY KEY,
    wallet_address VARCHAR(42) NOT NULL UNIQUE,
    name VARCHAR(255) NULL,
    bio TEXT NULL,
    avatar_url VARCHAR(500) NULL,
    twitter_handle VARCHAR(100) NULL,
    website_url VARCHAR(500) NULL,
    total_projects INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_wallet_address (wallet_address)
);

-- Projects table - NFT contracts/collections
CREATE TABLE projects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT NOT NULL UNIQUE,
    project_token_address VARCHAR(42) NOT NULL UNIQUE,
    creator_token_address VARCHAR(42) NOT NULL,
    creator_address VARCHAR(42) NOT NULL,
    artist_id INT NULL,
    
    -- Event data
    name VARCHAR(255) NOT NULL,
    block_number BIGINT NOT NULL,
    transaction_hash VARCHAR(66) NOT NULL,
    
    -- Additional project metadata
    token_name VARCHAR(255) NULL,
    token_symbol VARCHAR(10) NULL,
    base_uri TEXT NULL,
    mint_fee BIGINT NULL,
    contract_uri TEXT NULL,
    public_trading_time BIGINT NULL,
    
    -- Project stats (calculated fields)
    total_mints INT DEFAULT 0,
    unique_minters INT DEFAULT 0,
    max_supply INT NULL,
    floor_price BIGINT NULL,
    
    -- Status and metadata
    is_active BOOLEAN DEFAULT TRUE,
    is_featured BOOLEAN DEFAULT FALSE,
    description TEXT NULL,
    image_url VARCHAR(500) NULL,
    external_url VARCHAR(500) NULL,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_project_id (project_id),
    INDEX idx_project_token (project_token_address),
    INDEX idx_creator_address (creator_address),
    INDEX idx_block_number (block_number),
    INDEX idx_is_active (is_active),
    
    FOREIGN KEY (artist_id) REFERENCES artists(id) ON DELETE SET NULL
);

-- Curators table - wallets that have minted
CREATE TABLE curators (
    id INT AUTO_INCREMENT PRIMARY KEY,
    wallet_address VARCHAR(42) NOT NULL UNIQUE,
    name VARCHAR(255) NULL,
    bio TEXT NULL,
    avatar_url VARCHAR(500) NULL,
    twitter_handle VARCHAR(100) NULL,
    website_url VARCHAR(500) NULL,
    
    -- Curator stats
    total_mints INT DEFAULT 0,
    unique_projects_minted INT DEFAULT 0,
    total_spent BIGINT DEFAULT 0,
    first_mint_date TIMESTAMP NULL,
    last_mint_date TIMESTAMP NULL,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_wallet_address (wallet_address),
    INDEX idx_total_mints (total_mints)
);

-- Mints table - individual mint transactions
CREATE TABLE mints (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    curator_id INT NOT NULL,
    
    -- Transaction details
    token_id BIGINT NOT NULL,
    transaction_hash VARCHAR(66) NOT NULL UNIQUE,
    block_number BIGINT NOT NULL,
    block_timestamp TIMESTAMP NOT NULL,
    
    -- Mint details
    mint_price BIGINT NULL,
    gas_used BIGINT NULL,
    gas_price BIGINT NULL,
    
    -- NFT metadata (if available)
    token_uri TEXT NULL,
    metadata_json JSON NULL,
    image_url VARCHAR(500) NULL,
    
    -- Evolutionary tracking for fxhash
    parent_token_id BIGINT NULL,
    generation INT DEFAULT 0,
    offspring_count INT DEFAULT 0,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_project_id (project_id),
    INDEX idx_curator_id (curator_id),
    INDEX idx_token_id (token_id),
    INDEX idx_transaction_hash (transaction_hash),
    INDEX idx_block_number (block_number),
    INDEX idx_block_timestamp (block_timestamp),
    INDEX idx_parent_token (parent_token_id),
    INDEX idx_generation (generation),
    
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (curator_id) REFERENCES curators(id) ON DELETE CASCADE,
    
    UNIQUE KEY unique_project_token (project_id, token_id)
);

-- Evolution chains table - tracks parent-child relationships for evolutionary NFTs
CREATE TABLE evolution_chains (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    root_token_id BIGINT NOT NULL,
    parent_token_id BIGINT NULL,
    child_token_id BIGINT NOT NULL,
    generation INT NOT NULL,
    chain_length INT NOT NULL,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_project_id (project_id),
    INDEX idx_root_token (root_token_id),
    INDEX idx_parent_token (parent_token_id),
    INDEX idx_child_token (child_token_id),
    INDEX idx_generation (generation),
    INDEX idx_chain_length (chain_length),
    
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    UNIQUE KEY unique_evolution (project_id, parent_token_id, child_token_id)
);

-- Wiki pages table - for community documentation
CREATE TABLE wiki_pages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NULL,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    
    -- Authorship
    created_by_curator_id INT NULL,
    last_edited_by_curator_id INT NULL,
    
    -- Status
    is_published BOOLEAN DEFAULT FALSE,
    view_count INT DEFAULT 0,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_project_id (project_id),
    INDEX idx_slug (slug),
    INDEX idx_is_published (is_published),
    
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by_curator_id) REFERENCES curators(id) ON DELETE SET NULL,
    FOREIGN KEY (last_edited_by_curator_id) REFERENCES curators(id) ON DELETE SET NULL,
    
    UNIQUE KEY unique_slug (slug)
);

-- Contract events table - tracks specific function calls on project contracts
CREATE TABLE contract_events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    contract_address VARCHAR(42) NOT NULL,
    function_name VARCHAR(50) NOT NULL,
    transaction_hash VARCHAR(66) NOT NULL,
    block_number BIGINT NOT NULL,
    block_timestamp TIMESTAMP NOT NULL,
    
    -- Function parameters
    from_address VARCHAR(42) NOT NULL,
    to_address VARCHAR(42) NULL,
    parent_id BIGINT NULL,
    token_id BIGINT NULL,
    new_token_id BIGINT NULL,
    amount BIGINT NULL,
    permission INT NULL,
    mint_price BIGINT NULL,
    
    -- Transaction details
    gas_used BIGINT NULL,
    gas_price BIGINT NULL,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_contract_address (contract_address),
    INDEX idx_function_name (function_name),
    INDEX idx_transaction_hash (transaction_hash),
    INDEX idx_block_number (block_number),
    INDEX idx_block_timestamp (block_timestamp),
    INDEX idx_from_address (from_address),
    INDEX idx_token_id (token_id),
    INDEX idx_parent_id (parent_id),
    UNIQUE KEY unique_transaction_token (transaction_hash, token_id)
);

-- Indexing status table - tracks what blocks have been processed
CREATE TABLE indexing_status (
    id INT AUTO_INCREMENT PRIMARY KEY,
    contract_address VARCHAR(42) NOT NULL UNIQUE,
    last_indexed_block BIGINT NOT NULL DEFAULT 0,
    last_indexed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE,
    
    INDEX idx_contract_address (contract_address)
);

-- Indexer runs table - tracks detailed progress and statistics for each indexer run
CREATE TABLE indexer_runs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    indexer_type ENUM('fxhash', 'contract') NOT NULL,
    start_block BIGINT NOT NULL,
    end_block BIGINT NULL,
    last_processed_block BIGINT NOT NULL,
    
    -- Statistics
    total_events_processed INT DEFAULT 0,
    total_transactions_processed INT DEFAULT 0,
    events_by_function JSON NULL, -- Store breakdown like {"evolve": 10, "mint": 5}
    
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
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_indexer_type (indexer_type),
    INDEX idx_status (status),
    INDEX idx_started_at (started_at),
    INDEX idx_last_processed_block (last_processed_block)
);

-- Insert initial contract addresses to monitor
-- You'll need to replace these with actual fxhash contract addresses
INSERT INTO indexing_status (contract_address, last_indexed_block) VALUES
('0x0000000000000000000000000000000000000001', 0),
('0x0000000000000000000000000000000000000002', 0);

-- Create views for common queries

-- Top minters view
CREATE VIEW top_minters AS
SELECT 
    c.wallet_address,
    c.name,
    c.total_mints,
    c.unique_projects_minted,
    c.total_spent,
    COUNT(DISTINCT p.id) as projects_discovered
FROM curators c
LEFT JOIN mints m ON c.id = m.curator_id
LEFT JOIN projects p ON m.project_id = p.id
GROUP BY c.id
ORDER BY c.total_mints DESC;

-- Project statistics view
CREATE VIEW project_stats AS
SELECT 
    p.project_id,
    p.name,
    p.project_token_address,
    a.wallet_address as artist_address,
    a.name as artist_name,
    p.total_mints,
    p.unique_minters,
    MIN(m.block_timestamp) as first_mint,
    MAX(m.block_timestamp) as latest_mint,
    AVG(m.mint_price) as avg_mint_price,
    MAX(ec.chain_length) as longest_evolution_chain
FROM projects p
LEFT JOIN artists a ON p.artist_id = a.id
LEFT JOIN mints m ON p.id = m.project_id
LEFT JOIN evolution_chains ec ON p.id = ec.project_id
GROUP BY p.id;
