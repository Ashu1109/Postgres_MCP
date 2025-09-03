#!/bin/bash

# PostgreSQL MCP Server Startup Script
# This script allows you to easily switch between different database configurations

# Default configuration
DEFAULT_DB_URL="postgresql://localhost:5432/postgres"

# Check if DATABASE_URL is provided as argument
if [ "$1" != "" ]; then
    export DATABASE_URL="$1"
    echo "Using database URL: $DATABASE_URL"
elif [ -f ".env" ]; then
    echo "Loading configuration from .env file..."
    source .env
else
    echo "No database URL provided, using default: $DEFAULT_DB_URL"
    export DATABASE_URL="$DEFAULT_DB_URL"
fi

# Build the project if dist doesn't exist
if [ ! -d "dist" ]; then
    echo "Building TypeScript project..."
    npm run build
fi

# Start the MCP server
echo "Starting PostgreSQL MCP Server..."
node dist/index.js
