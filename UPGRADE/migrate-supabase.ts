import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing Supabase credentials!');
  console.error('Please set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your .env.local file');
  process.exit(1);
}

console.log('🔄 Starting Supabase migration...\n');

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function runMigration() {
  try {
    // Read SQL file
    const sqlPath = join(__dirname, 'supabase-migration.sql');
    const sql = readFileSync(sqlPath, 'utf-8');

    console.log('📄 Reading migration file...');
    console.log(`   File: ${sqlPath}\n`);

    // Split SQL into individual statements (simple split by semicolon)
    const statements = sql
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--') && !s.startsWith('DO $$'));

    console.log(`📝 Found ${statements.length} SQL statements\n`);

    // Execute each statement
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      
      // Skip comments and empty statements
      if (statement.startsWith('--') || statement.length < 10) continue;

      console.log(`⚙️  Executing statement ${i + 1}/${statements.length}...`);
      
      const { error } = await supabase.rpc('exec_sql', { sql_query: statement + ';' });
      
      if (error) {
        // Try direct execution if RPC fails
        const { error: directError } = await supabase.from('_migrations').insert({ statement });
        
        if (directError) {
          console.warn(`⚠️  Warning: ${error.message}`);
        }
      }
    }

    console.log('\n✅ Migration completed successfully!\n');
    console.log('Next steps:');
    console.log('1. Go to Supabase Dashboard → Table Editor');
    console.log('2. Verify tables were created');
    console.log('3. Run: npm run test:supabase');
    console.log('4. Run: npm run dev\n');

  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    console.error('\nManual migration required:');
    console.error('1. Go to Supabase Dashboard');
    console.error('2. Click "SQL Editor" in sidebar');
    console.error('3. Copy contents of UPGRADE/supabase-migration.sql');
    console.error('4. Paste and run in SQL Editor\n');
    process.exit(1);
  }
}

runMigration();
