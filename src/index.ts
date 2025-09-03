#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";
import { PostgresService } from "./postgres-service.js";
import dotenv from "dotenv";

// Load environment variables
dotenv.config();

class PostgresMCPServer {
  private server: Server;
  private postgresService: PostgresService;

  constructor() {
    this.server = new Server({
      name: "postgres-mcp-server",
      version: "1.0.0",
    });

    this.postgresService = new PostgresService(
      process.env.DATABASE_URL || "postgresql://localhost:5432/postgres"
    );

    this.setupToolHandlers();
  }

  private setupToolHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: "execute_query",
            description: "Execute a SQL query on the PostgreSQL database",
            inputSchema: {
              type: "object",
              properties: {
                query: {
                  type: "string",
                  description: "SQL query to execute",
                },
                params: {
                  type: "array",
                  items: { type: "string" },
                  description: "Optional parameters for prepared statements",
                  default: [],
                },
              },
              required: ["query"],
            },
          },
          {
            name: "list_tables",
            description: "List all tables in the current database",
            inputSchema: {
              type: "object",
              properties: {
                schema: {
                  type: "string",
                  description: "Schema name (defaults to public)",
                  default: "public",
                },
              },
            },
          },
          {
            name: "describe_table",
            description:
              "Get detailed information about a specific table including columns, types, and constraints",
            inputSchema: {
              type: "object",
              properties: {
                table_name: {
                  type: "string",
                  description: "Name of the table to describe",
                },
                schema: {
                  type: "string",
                  description: "Schema name (defaults to public)",
                  default: "public",
                },
              },
              required: ["table_name"],
            },
          },
          {
            name: "get_database_schema",
            description:
              "Get complete database schema including all tables, columns, relationships, and constraints",
            inputSchema: {
              type: "object",
              properties: {
                schema: {
                  type: "string",
                  description: "Schema name (defaults to public)",
                  default: "public",
                },
              },
            },
          },
          {
            name: "insert_data",
            description: "Insert data into a table",
            inputSchema: {
              type: "object",
              properties: {
                table_name: {
                  type: "string",
                  description: "Name of the table to insert into",
                },
                data: {
                  type: "object",
                  description: "Data to insert as key-value pairs",
                },
                schema: {
                  type: "string",
                  description: "Schema name (defaults to public)",
                  default: "public",
                },
              },
              required: ["table_name", "data"],
            },
          },
          {
            name: "update_data",
            description: "Update data in a table",
            inputSchema: {
              type: "object",
              properties: {
                table_name: {
                  type: "string",
                  description: "Name of the table to update",
                },
                data: {
                  type: "object",
                  description: "Data to update as key-value pairs",
                },
                where_clause: {
                  type: "string",
                  description:
                    "WHERE clause for the update (without WHERE keyword)",
                },
                where_params: {
                  type: "array",
                  items: { type: "string" },
                  description: "Parameters for the WHERE clause",
                  default: [],
                },
                schema: {
                  type: "string",
                  description: "Schema name (defaults to public)",
                  default: "public",
                },
              },
              required: ["table_name", "data", "where_clause"],
            },
          },
          {
            name: "delete_data",
            description: "Delete data from a table",
            inputSchema: {
              type: "object",
              properties: {
                table_name: {
                  type: "string",
                  description: "Name of the table to delete from",
                },
                where_clause: {
                  type: "string",
                  description:
                    "WHERE clause for the deletion (without WHERE keyword)",
                },
                where_params: {
                  type: "array",
                  items: { type: "string" },
                  description: "Parameters for the WHERE clause",
                  default: [],
                },
                schema: {
                  type: "string",
                  description: "Schema name (defaults to public)",
                  default: "public",
                },
              },
              required: ["table_name", "where_clause"],
            },
          },
        ],
      };
    });

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case "execute_query":
            return await this.handleExecuteQuery(args);
          case "list_tables":
            return await this.handleListTables(args);
          case "describe_table":
            return await this.handleDescribeTable(args);
          case "get_database_schema":
            return await this.handleGetDatabaseSchema(args);
          case "insert_data":
            return await this.handleInsertData(args);
          case "update_data":
            return await this.handleUpdateData(args);
          case "delete_data":
            return await this.handleDeleteData(args);
          default:
            throw new McpError(
              ErrorCode.MethodNotFound,
              `Unknown tool: ${name}`
            );
        }
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        throw new McpError(
          ErrorCode.InternalError,
          `Database operation failed: ${errorMessage}`
        );
      }
    });
  }

  private async handleExecuteQuery(args: any) {
    const { query, params = [] } = args;
    const result = await this.postgresService.executeQuery(query, params);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  }

  private async handleListTables(args: any) {
    const { schema = "public" } = args;
    const tables = await this.postgresService.listTables(schema);

    return {
      content: [
        {
          type: "text",
          text: `Tables in schema '${schema}':\n${tables
            .map((t) => `- ${t.table_name} (${t.table_type})`)
            .join("\n")}`,
        },
      ],
    };
  }

  private async handleDescribeTable(args: any) {
    const { table_name, schema = "public" } = args;
    const description = await this.postgresService.describeTable(
      table_name,
      schema
    );

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(description, null, 2),
        },
      ],
    };
  }

  private async handleGetDatabaseSchema(args: any) {
    const { schema = "public" } = args;
    const dbSchema = await this.postgresService.getDatabaseSchema(schema);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(dbSchema, null, 2),
        },
      ],
    };
  }

  private async handleInsertData(args: any) {
    const { table_name, data, schema = "public" } = args;
    const result = await this.postgresService.insertData(
      table_name,
      data,
      schema
    );

    return {
      content: [
        {
          type: "text",
          text: `Successfully inserted data into ${schema}.${table_name}. Affected rows: ${result.rowCount}`,
        },
      ],
    };
  }

  private async handleUpdateData(args: any) {
    const {
      table_name,
      data,
      where_clause,
      where_params = [],
      schema = "public",
    } = args;
    const result = await this.postgresService.updateData(
      table_name,
      data,
      where_clause,
      where_params,
      schema
    );

    return {
      content: [
        {
          type: "text",
          text: `Successfully updated data in ${schema}.${table_name}. Affected rows: ${result.rowCount}`,
        },
      ],
    };
  }

  private async handleDeleteData(args: any) {
    const {
      table_name,
      where_clause,
      where_params = [],
      schema = "public",
    } = args;
    const result = await this.postgresService.deleteData(
      table_name,
      where_clause,
      where_params,
      schema
    );

    return {
      content: [
        {
          type: "text",
          text: `Successfully deleted data from ${schema}.${table_name}. Affected rows: ${result.rowCount}`,
        },
      ],
    };
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error("PostgreSQL MCP server running on stdio");
  }
}

const server = new PostgresMCPServer();
server.run().catch(console.error);
