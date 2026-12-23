import { type MigrateUpArgs, sql } from '@payloadcms/db-sqlite'

// Freeze the registered locales at migration time, including currently hidden languages.
const locales = 'en de el fr es it nl fi ru pl uk ro tr hu sv cs pt sr bg hr da'.split(' ')

export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const table of ['pages', 'posts', '_pages_v', '_posts_v']) {
    const version = table.startsWith('_')
    const prefix = version ? 'version_' : ''
    const target = table + '_locales'
    const slug = prefix + 'slug'
    const generate = prefix + 'generate_slug'
    const title = prefix + 'title'
    const page = table.includes('pages')
    const columns = await db.all<{ name: string }>(sql.raw(`PRAGMA table_info(${target})`))
    if (!columns.length) throw new Error(`Missing required table ${target}`)
    const fields = [
      [slug, 'text'],
      [generate, 'integer DEFAULT true'],
    ]
    if (page) fields.push([title, 'text'])
    for (const [name, type] of fields) {
      if (!columns.some((column) => column.name === name)) {
        await db.run(sql.raw(`ALTER TABLE ${target} ADD COLUMN ${name} ${type}`))
      }
    }

    // Preserve existing translations and shared columns. Freeze saved URLs until
    // an editor explicitly regenerates them. Each revision uses its own values.
    await db.run(
      sql.raw(`
      WITH languages(code) AS (VALUES ${locales.map((code) => `('${code}')`).join(',')})
      INSERT INTO ${target} (_parent_id, _locale, ${slug}, ${generate}${page ? ', ' + title : ''})
      SELECT d.id, code, d.${slug},
        CASE WHEN NULLIF(d.${slug}, '') IS NULL THEN COALESCE(d.${generate}, 1) ELSE 0 END
        ${page ? ', d.' + title : ''}
      FROM ${table} d CROSS JOIN languages WHERE true
      ON CONFLICT (_locale, _parent_id) DO UPDATE SET
        ${slug} = COALESCE(${target}.${slug}, excluded.${slug}),
        ${generate} = CASE WHEN ${target}.${slug} IS NULL THEN excluded.${generate}
          ELSE ${target}.${generate} END
        ${page ? `, ${title} = COALESCE(${target}.${title}, excluded.${title})` : ''}
    `),
    )
    await db.run(
      sql.raw(`CREATE ${version ? '' : 'UNIQUE'} INDEX IF NOT EXISTS
      ${target}_${slug}_idx ON ${target} (${slug}, _locale)`),
    )
  }
}

export async function down(): Promise<void> {
  throw new Error(
    'Shared slugs cannot represent per-language edits. Restore the pre-migration backup with the previous release.',
  )
}
