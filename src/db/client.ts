import { Client, QueryResult } from "pg";
import { env } from "../config/env.js";

const client = new Client({
  host: env.databaseHost,
  user: env.databaseLogin,
  password: env.databasePassword,
  database: env.databaseName,
  port: env.databasePort,
  ssl: {
    rejectUnauthorized: true,
  },
});

let connectionPromise: Promise<void> | null = null;
let transactionQueue: Promise<unknown> = Promise.resolve();

export async function connectDatabase(): Promise<void> {
  if (!connectionPromise) {
    connectionPromise = client.connect().then(() => {
      console.log("Database connected");
    }).catch((error: unknown) => {
      connectionPromise = null;
      throw error;
    });
  }
  await connectionPromise;
}

type QueryFn = <T extends Record<string, any> = Record<string, any>>(command: string, values?: unknown[]) => Promise<QueryResult<T>>;

export class Main {
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = transactionQueue.then(task);
    transactionQueue = run.then(() => undefined, () => undefined);
    return run;
  }

  async query<T extends Record<string, any> = Record<string, any>>(
    command: string,
    values: unknown[] = []
  ): Promise<QueryResult<T>> {
    return this.enqueue(async () => {
      await connectDatabase();
      return client.query<T>(command, values);
    });
  }

  async transaction<T>(callback: (query: QueryFn) => Promise<T>): Promise<T> {
    return this.enqueue(async () => {
      await connectDatabase();
      await client.query("BEGIN");
      const query: QueryFn = <T extends Record<string, any> = Record<string, any>>(command: string, values: unknown[] = []) => client.query<T>(command, values);
      try {
        const result = await callback(query);
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    });
  }
}

export const db = new Main();
