export type SqlValue = string | number | null;
export type SqlRow = Record<string, SqlValue>;

export interface SqlDriver {
  all(sql: string, params: SqlValue[]): Promise<SqlRow[]>;
  first(sql: string, params: SqlValue[]): Promise<SqlRow | null>;
}

export interface Query {
  sql: string;
  params: SqlValue[];
}
