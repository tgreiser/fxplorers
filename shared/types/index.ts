// FXplorers TypeScript Interfaces
// Shared types across API, Frontend, and Ingestion services
// Note: This file is library-agnostic and doesn't import external dependencies

// Basic type aliases
export type Address = `0x${string}`
export type TransactionHash = `0x${string}`

// Database entity interfaces
export interface Artist {
  id: number
  walletAddress: Address
  name?: string
  bio?: string
  avatarUrl?: string
  twitterHandle?: string
  websiteUrl?: string
  totalProjects: number
  createdAt: Date
  updatedAt: Date
}

export interface Project {
  id: number
  projectId: string // bigint as string
  projectTokenAddress: Address
  creatorTokenAddress: Address
  creatorAddress: Address
  artistId?: number
  
  // Event data
  name: string
  blockNumber: string // bigint as string
  transactionHash: TransactionHash
  
  // Additional metadata
  tokenName?: string
  tokenSymbol?: string
  baseUri?: string
  mintFee?: string // bigint as string
  contractUri?: string
  publicTradingTime?: string // bigint as string
  
  // Stats
  totalMints: number
  uniqueMinters: number
  maxSupply?: number
  floorPrice?: string // bigint as string
  
  // Metadata
  isActive: boolean
  isFeatured: boolean
  description?: string
  imageUrl?: string
  externalUrl?: string
  
  createdAt: Date
  updatedAt: Date
}

export interface Curator {
  id: number
  walletAddress: Address
  name?: string
  bio?: string
  avatarUrl?: string
  twitterHandle?: string
  websiteUrl?: string
  
  // Stats
  totalMints: number
  uniqueProjectsMinted: number
  totalSpent: string // bigint as string
  firstMintDate?: Date
  lastMintDate?: Date
  
  createdAt: Date
  updatedAt: Date
}

export interface Mint {
  id: number
  projectId: number
  curatorId: number
  
  // Transaction details
  tokenId: string // bigint as string for JSON serialization
  transactionHash: TransactionHash
  blockNumber: string // bigint as string
  blockTimestamp: Date
  
  // Mint details
  mintPrice?: string // bigint as string
  gasUsed?: string // bigint as string
  gasPrice?: string // bigint as string
  
  // NFT metadata
  tokenUri?: string
  metadataJson?: Record<string, any>
  imageUrl?: string
  
  // Evolution tracking
  parentTokenId?: string // bigint as string
  generation: number
  offspringCount: number
  
  createdAt: Date
  updatedAt: Date
}

export interface EvolutionChain {
  id: number
  projectId: number
  rootTokenId: string // bigint as string
  parentTokenId?: string // bigint as string
  childTokenId: string // bigint as string
  generation: number
  chainLength: number
  createdAt: Date
}

export interface WikiPage {
  id: number
  projectId?: number
  title: string
  slug: string
  content: string
  createdByCuratorId?: number
  lastEditedByCuratorId?: number
  isPublished: boolean
  viewCount: number
  createdAt: Date
  updatedAt: Date
}

export interface IndexingStatus {
  id: number
  contractAddress: Address
  lastIndexedBlock: string // bigint as string
  lastIndexedAt: Date
  isActive: boolean
}

// API Response types
export interface ProjectStats extends Project {
  artist?: Artist
  firstMint?: Date
  latestMint?: Date
  avgMintPrice?: number
  longestEvolutionChain?: number
}

export interface TopMinter extends Curator {
  projectsDiscovered: number
}

// Event types (for ingestion service to implement)
export interface ProjectCreatedEvent {
  projectId: string // bigint as string
  projectToken: Address
  creatorToken: Address
  creator: Address
  name: string
}

export interface ProjectCreatedEventWithMetadata extends ProjectCreatedEvent {
  blockNumber: string // bigint as string
  transactionHash: TransactionHash
  owner?: Address
  tokenName?: string
  tokenSymbol?: string
  baseURI?: string
  mintFee?: string // bigint as string
  contractURI?: string
  publicTradingTime?: string // bigint as string
}

// Ingestion types
export interface ContractConfig {
  address: Address
  startBlock?: string // bigint as string
  isActive: boolean
}

export interface MintTransaction {
  tokenId: string // bigint as string
  to: Address
  transactionHash: TransactionHash
  blockNumber: string // bigint as string
  blockTimestamp: Date
  value?: string // bigint as string
  gasUsed?: string // bigint as string
  gasPrice?: string // bigint as string
}

// API request/response types
export interface CreateArtistRequest {
  walletAddress: Address
  name?: string
  bio?: string
  avatarUrl?: string
  twitterHandle?: string
  websiteUrl?: string
}

export interface CreateCuratorRequest {
  walletAddress: Address
  name?: string
  bio?: string
  avatarUrl?: string
  twitterHandle?: string
  websiteUrl?: string
}

export interface UpdateProjectRequest {
  description?: string
  imageUrl?: string
  externalUrl?: string
  isFeatured?: boolean
}

export interface CreateWikiPageRequest {
  projectId?: number
  title: string
  content: string
  createdByCuratorId?: number
}

export interface UpdateWikiPageRequest {
  title?: string
  content?: string
  lastEditedByCuratorId?: number
  isPublished?: boolean
}

// API response wrappers
export interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: string
  message?: string
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  limit: number
  hasNext: boolean
  hasPrev: boolean
}

// Dashboard/Analytics types
export interface DashboardStats {
  totalProjects: number
  totalMints: number
  totalCurators: number
  totalArtists: number
  recentMints: Mint[]
  topProjects: ProjectStats[]
  topMinters: TopMinter[]
  featuredProjects: Project[]
}

export interface EvolutionStats {
  longestChain: {
    projectId: number
    projectName: string
    chainLength: number
    rootTokenId: string // bigint as string
  }
  mostOffspring: {
    projectId: number
    projectName: string
    tokenId: string // bigint as string
    offspringCount: number
  }
  generationDistribution: {
    generation: number
    count: number
  }[]
}

export interface ProjectAnalytics {
  mintingTimeline: {
    date: string
    mintCount: number
    uniqueMinters: number
  }[]
  topMinters: {
    curator: Curator
    mintCount: number
    totalSpent: string // bigint as string
  }[]
  priceHistory: {
    date: string
    avgPrice: number
    minPrice: number
    maxPrice: number
  }[]
  evolutionData: {
    totalGenerations: number
    maxChainLength: number
    totalOffspring: number
  }
}

// Filter types for API queries
export interface ProjectFilters {
  artistAddress?: Address
  isActive?: boolean
  isFeatured?: boolean
  minMints?: number
  maxMints?: number
  searchTerm?: string
  sortBy?: 'name' | 'totalMints' | 'createdAt' | 'uniqueMinters'
  sortOrder?: 'asc' | 'desc'
}

export interface MintFilters {
  projectId?: number
  curatorAddress?: Address
  minPrice?: string // bigint as string
  maxPrice?: string // bigint as string
  generation?: number
  hasParent?: boolean
  dateFrom?: Date
  dateTo?: Date
  sortBy?: 'blockTimestamp' | 'mintPrice' | 'generation'
  sortOrder?: 'asc' | 'desc'
}

// Database connection types
export interface DatabaseConfig {
  host: string
  port: number
  database: string
  user: string
  password: string
}

// Environment configuration
export interface AppConfig {
  nodeEnv: string
  apiPort: number
  database: DatabaseConfig
  rpcUrl: string
  ingestionInterval: number
  contracts: ContractConfig[]
}
