import pg from "pg";

const { Pool } = pg;

export interface TableInfo {
  table_name: string;
  table_type: string;
  table_schema: string;
}

export interface ColumnInfo {
  column_name: string;
  data_type: string;
  is_nullable: string;
  column_default: string | null;
  character_maximum_length: number | null;
  numeric_precision: number | null;
  numeric_scale: number | null;
  is_primary_key: boolean;
  is_foreign_key: boolean;
  foreign_table: string | null;
  foreign_column: string | null;
}

export interface TableDescription {
  table_name: string;
  table_type: string;
  columns: ColumnInfo[];
  primary_keys: string[];
  foreign_keys: Array<{
    column_name: string;
    foreign_table: string;
    foreign_column: string;
  }>;
  indexes: Array<{
    index_name: string;
    columns: string[];
    is_unique: boolean;
  }>;
}

export interface DatabaseSchema {
  schema_name: string;
  tables: TableDescription[];
  views: TableDescription[];
}

export class PostgresService {
  private pool: pg.Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      max: parseInt(process.env.MAX_CONNECTIONS || "20"),
      idleTimeoutMillis: parseInt(process.env.IDLE_TIMEOUT || "30000"),
      connectionTimeoutMillis: parseInt(
        process.env.CONNECTION_TIMEOUT || "60000"
      ),
    });

    // Test connection on initialization
    this.testConnection();
  }

  private async testConnection(): Promise<void> {
    try {
      const client = await this.pool.connect();
      await client.query("SELECT NOW()");
      client.release();
      console.error("✅ Database connection established successfully");
    } catch (error) {
      console.error("❌ Database connection failed:", error);
      throw error;
    }
  }

  async executeQuery(query: string, params: any[] = []): Promise<any> {
    const client = await this.pool.connect();
    try {
      const result = await client.query(query, params);
      return {
        rows: result.rows,
        rowCount: result.rowCount,
        command: result.command,
        fields: result.fields?.map((f) => ({
          name: f.name,
          dataTypeID: f.dataTypeID,
        })),
      };
    } finally {
      client.release();
    }
  }

  async listTables(schema: string = "public"): Promise<TableInfo[]> {
    const query = `
      SELECT 
        table_name,
        table_type,
        table_schema
      FROM information_schema.tables 
      WHERE table_schema = $1
      AND table_type IN ('BASE TABLE', 'VIEW')
      ORDER BY table_name;
    `;

    const result = await this.executeQuery(query, [schema]);
    return result.rows;
  }

  async describeTable(
    tableName: string,
    schema: string = "public"
  ): Promise<TableDescription> {
    // Get column information
    const columnQuery = `
      SELECT 
        c.column_name,
        c.data_type,
        c.is_nullable,
        c.column_default,
        c.character_maximum_length,
        c.numeric_precision,
        c.numeric_scale,
        CASE WHEN pk.column_name IS NOT NULL THEN true ELSE false END as is_primary_key,
        CASE WHEN fk.column_name IS NOT NULL THEN true ELSE false END as is_foreign_key,
        fk.foreign_table_name as foreign_table,
        fk.foreign_column_name as foreign_column
      FROM information_schema.columns c
      LEFT JOIN (
        SELECT ku.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage ku
        ON tc.constraint_name = ku.constraint_name
        WHERE tc.constraint_type = 'PRIMARY KEY'
        AND tc.table_name = $1
        AND tc.table_schema = $2
      ) pk ON c.column_name = pk.column_name
      LEFT JOIN (
        SELECT 
          ku.column_name,
          ccu.table_name AS foreign_table_name,
          ccu.column_name AS foreign_column_name
        FROM information_schema.table_constraints AS tc
        JOIN information_schema.key_column_usage AS ku
        ON tc.constraint_name = ku.constraint_name
        JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
        WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_name = $1
        AND tc.table_schema = $2
      ) fk ON c.column_name = fk.column_name
      WHERE c.table_name = $1
      AND c.table_schema = $2
      ORDER BY c.ordinal_position;
    `;

    // Get table type
    const tableQuery = `
      SELECT table_type
      FROM information_schema.tables
      WHERE table_name = $1 AND table_schema = $2;
    `;

    // Get indexes
    const indexQuery = `
      SELECT 
        i.indexname as index_name,
        i.indexdef,
        CASE WHEN i.indexdef LIKE '%UNIQUE%' THEN true ELSE false END as is_unique
      FROM pg_indexes i
      WHERE i.tablename = $1 AND i.schemaname = $2;
    `;

    const [columnResult, tableResult, indexResult] = await Promise.all([
      this.executeQuery(columnQuery, [tableName, schema]),
      this.executeQuery(tableQuery, [tableName, schema]),
      this.executeQuery(indexQuery, [tableName, schema]),
    ]);

    const columns: ColumnInfo[] = columnResult.rows;
    const primaryKeys = columns
      .filter((c) => c.is_primary_key)
      .map((c) => c.column_name);
    const foreignKeys = columns
      .filter((c) => c.is_foreign_key)
      .map((c) => ({
        column_name: c.column_name,
        foreign_table: c.foreign_table!,
        foreign_column: c.foreign_column!,
      }));

    const indexes = indexResult.rows.map((idx: any) => ({
      index_name: idx.index_name,
      columns: this.parseIndexColumns(idx.indexdef),
      is_unique: idx.is_unique,
    }));

    return {
      table_name: tableName,
      table_type: tableResult.rows[0]?.table_type || "BASE TABLE",
      columns,
      primary_keys: primaryKeys,
      foreign_keys: foreignKeys,
      indexes,
    };
  }

  private parseIndexColumns(indexDef: string): string[] {
    // Simple parser for index definition to extract column names
    const match = indexDef.match(/\((.*?)\)/);
    if (match) {
      return match[1].split(",").map((col) => col.trim().replace(/"/g, ""));
    }
    return [];
  }

  async getDatabaseSchema(schema: string = "public"): Promise<DatabaseSchema> {
    const tables = await this.listTables(schema);
    const baseTables = tables.filter((t) => t.table_type === "BASE TABLE");
    const views = tables.filter((t) => t.table_type === "VIEW");

    const [tableDescriptions, viewDescriptions] = await Promise.all([
      Promise.all(
        baseTables.map((t) => this.describeTable(t.table_name, schema))
      ),
      Promise.all(views.map((v) => this.describeTable(v.table_name, schema))),
    ]);

    return {
      schema_name: schema,
      tables: tableDescriptions,
      views: viewDescriptions,
    };
  }

  async insertData(
    tableName: string,
    data: Record<string, any>,
    schema: string = "public"
  ): Promise<any> {
    const columns = Object.keys(data);
    const values = Object.values(data);
    const placeholders = values.map((_, index) => `$${index + 1}`).join(", ");

    const query = `
      INSERT INTO "${schema}"."${tableName}" (${columns
      .map((col) => `"${col}"`)
      .join(", ")})
      VALUES (${placeholders})
      RETURNING *;
    `;

    return await this.executeQuery(query, values);
  }

  async updateData(
    tableName: string,
    data: Record<string, any>,
    whereClause: string,
    whereParams: any[] = [],
    schema: string = "public"
  ): Promise<any> {
    const columns = Object.keys(data);
    const values = Object.values(data);

    const setClause = columns
      .map((col, index) => `"${col}" = $${index + 1}`)
      .join(", ");

    const whereParamOffset = values.length;
    const adjustedWhereClause = whereClause.replace(
      /\$(\d+)/g,
      (match, num) => {
        return `$${parseInt(num) + whereParamOffset}`;
      }
    );

    const query = `
      UPDATE "${schema}"."${tableName}"
      SET ${setClause}
      WHERE ${adjustedWhereClause}
      RETURNING *;
    `;

    return await this.executeQuery(query, [...values, ...whereParams]);
  }

  async deleteData(
    tableName: string,
    whereClause: string,
    whereParams: any[] = [],
    schema: string = "public"
  ): Promise<any> {
    const query = `
      DELETE FROM "${schema}"."${tableName}"
      WHERE ${whereClause}
      RETURNING *;
    `;

    return await this.executeQuery(query, whereParams);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
