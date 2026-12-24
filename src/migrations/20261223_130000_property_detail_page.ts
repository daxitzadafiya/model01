import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

type SqliteDb = MigrateUpArgs['db'] | MigrateDownArgs['db']

async function tableHasColumn(db: SqliteDb, table: string, column: string): Promise<boolean> {
  const columns = await db.all<{ name: string }>(sql.raw(`PRAGMA table_info("${table}")`))
  if (!columns.length) throw new Error(`Missing required table "${table}"`)
  return columns.some((entry) => entry.name === column)
}

async function addColumnIfMissing(db: SqliteDb, table: string, column: string): Promise<void> {
  if (await tableHasColumn(db, table, column)) return
  await db.run(sql.raw(`ALTER TABLE "${table}" ADD COLUMN "${column}" text DEFAULT 'default'`))
}

async function dropColumnIfExists(db: SqliteDb, table: string, column: string): Promise<void> {
  if (!(await tableHasColumn(db, table, column))) return
  await db.run(sql.raw(`ALTER TABLE "${table}" DROP COLUMN "${column}"`))
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await addColumnIfMissing(db, 'pages', 'page_type')
  await addColumnIfMissing(db, '_pages_v', 'version_page_type')
  await db.run(sql`CREATE UNIQUE INDEX IF NOT EXISTS pages_single_property_detail ON pages (page_type)
    WHERE page_type = 'propertyDetails' AND _status = 'published' AND deleted_at IS NULL`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP INDEX IF EXISTS pages_single_property_detail`)
  await dropColumnIfExists(db, '_pages_v', 'version_page_type')
  await dropColumnIfExists(db, 'pages', 'page_type')
}
