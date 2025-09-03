# Quick Setup Guide for PostgreSQL MCP Server

## 🚀 Quick Start (3 Steps)

### 1. Configure Your Database
Create a `.env` file with your database URL:
```bash
cp env.example .env
# Edit .env with your database details
```

Example `.env`:
```env
DATABASE_URL=postgresql://username:password@localhost:5432/your_database
```

### 2. Configure Claude Desktop
Add this to your Claude Desktop config file:

**macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "postgres-mcp": {
      "command": "node",
      "args": ["/Users/aayushkaayushumar/Desktop/Postgres_mcp/dist/index.js"],
      "env": {
        "DATABASE_URL": "postgresql://username:password@localhost:5432/your_database"
      }
    }
  }
}
```

### 3. Start Using
Restart Claude Desktop and start asking database questions!

## 💡 Example Database URLs

Switch databases by changing the URL:

```bash
# Local development
postgresql://postgres:password@localhost:5432/myapp

# Remote server
postgresql://user:pass@db.example.com:5432/production

# Different port
postgresql://user:pass@localhost:5433/testdb
```

## 🔧 Alternative Startup Methods

### Method 1: Using the start script (recommended)
```bash
./start-server.sh "postgresql://user:pass@host:port/db"
```

### Method 2: Environment variable
```bash
export DATABASE_URL="postgresql://user:pass@host:port/db"
npm start
```

### Method 3: Update Claude config
Change the DATABASE_URL in `claude_desktop_config.json` and restart Claude.

## 📋 Available Commands in Claude

Once connected, you can ask Claude:

- **"Show me all tables in the database"** → Uses `list_tables`
- **"Describe the users table"** → Uses `describe_table`
- **"SELECT * FROM orders WHERE status = 'pending'"** → Uses `execute_query`
- **"Insert a new user with name 'John' and email 'john@example.com'"** → Uses `insert_data`
- **"Update user ID 5 to set status as 'active'"** → Uses `update_data`
- **"Delete orders older than 30 days"** → Uses `delete_data`
- **"Show me the complete database schema"** → Uses `get_database_schema`

## 🛠️ Troubleshooting

**"Database connection failed"**
- Check your DATABASE_URL format
- Verify database server is running
- Test connection with `psql` command

**"Tool not found in Claude"**
- Verify the absolute path in claude_desktop_config.json
- Restart Claude Desktop after config changes
- Check that `npm run build` completed successfully

**"Permission denied"**
- Ensure database user has necessary permissions
- For read-only access, grant SELECT permissions only
- For full access, grant appropriate INSERT/UPDATE/DELETE permissions

## 🔒 Security Tips

- Use dedicated database users with minimal required permissions
- Consider read-only users for data analysis
- Use environment variables for sensitive connection details
- Test with non-production databases first

---

**You're all set! Start querying your PostgreSQL database with Claude! 🎉**
