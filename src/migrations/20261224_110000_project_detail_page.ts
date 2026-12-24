import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

// Both detail types use the existing page_type column.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE UNIQUE INDEX IF NOT EXISTS pages_single_project_detail ON pages (page_type)
    WHERE page_type = 'projectDetails' AND _status = 'published' AND deleted_at IS NULL`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP INDEX IF EXISTS pages_single_project_detail`)
}
