import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing Supabase credentials!');
  console.error('Please set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your .env.local file');
  process.exit(1);
}

console.log('🧪 Testing Supabase connection...\n');

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function testConnection() {
  try {
    // Test 1: Connection
    console.log('1️⃣  Testing connection...');
    const { data: healthCheck, error: healthError } = await supabase
      .from('users')
      .select('count')
      .limit(0);

    if (healthError && healthError.code !== 'PGRST116') {
      throw new Error(`Connection failed: ${healthError.message}`);
    }
    console.log('   ✅ Connected to Supabase\n');

    // Test 2: Verify tables exist
    console.log('2️⃣  Verifying tables...');
    const tables = ['users', 'sessions', 'submissions', 'chat_messages', 'registered_faces', 'cooldowns'];
    
    for (const table of tables) {
      const { error } = await supabase.from(table).select('count').limit(0);
      
      if (error && error.code !== 'PGRST116') {
        throw new Error(`Table '${table}' not found or inaccessible`);
      }
      console.log(`   ✅ ${table}`);
    }
    console.log('');

    // Test 3: Create test user
    console.log('3️⃣  Testing write operations...');
    const testUsername = `test_${Date.now()}`;
    
    const { data: user, error: insertError } = await supabase
      .from('users')
      .insert({ username: testUsername, password: 'test123' })
      .select()
      .single();

    if (insertError) {
      throw new Error(`Insert failed: ${insertError.message}`);
    }
    console.log(`   ✅ Created test user: ${user.username}\n`);

    // Test 4: Read test user
    console.log('4️⃣  Testing read operations...');
    const { data: readUser, error: readError } = await supabase
      .from('users')
      .select('*')
      .eq('username', testUsername)
      .single();

    if (readError) {
      throw new Error(`Read failed: ${readError.message}`);
    }
    console.log(`   ✅ Read user: ${readUser.username}\n`);

    // Test 5: Delete test user
    console.log('5️⃣  Testing delete operations...');
    const { error: deleteError } = await supabase
      .from('users')
      .delete()
      .eq('id', user.id);

    if (deleteError) {
      throw new Error(`Delete failed: ${deleteError.message}`);
    }
    console.log('   ✅ Deleted test user\n');

    // Success
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ All tests passed!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    console.log('Your Supabase database is ready to use.');
    console.log('Run: npm run dev\n');

  } catch (error: any) {
    console.error('\n❌ Test failed:', error.message);
    console.error('\nTroubleshooting:');
    console.error('1. Check your .env.local file has correct credentials');
    console.error('2. Run migration: npm run migrate:supabase');
    console.error('3. Check Supabase Dashboard → Table Editor\n');
    process.exit(1);
  }
}

testConnection();
