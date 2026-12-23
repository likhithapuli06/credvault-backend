import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import Admin from '../models/Admin.js';

async function seedAdmin() {
  const username = (process.env.ADMIN_USERNAME || process.argv[2] || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || process.argv[3] || '';

  if (!username || !password) {
    console.error(
      'Missing admin credentials. Provide ADMIN_USERNAME and ADMIN_PASSWORD via environment variables or CLI arguments:'
    );
    console.error('  ADMIN_USERNAME=admin ADMIN_PASSWORD=StrongPassword123 npm run seed');
    console.error('  node utils/seedAdmin.js admin StrongPassword123');
    process.exit(1);
  }

  if (username.length < 3) {
    console.error('Username must be at least 3 characters long.');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('Password must be at least 8 characters long.');
    process.exit(1);
  }

  try {
    await connectDatabase(env.mongoUri);

    const existingAdmin = await Admin.findOne({ username });
    if (existingAdmin) {
      console.log(`Admin account "${username}" already exists. Skipping creation.`);
    } else {
      await Admin.create({ username, password });
      console.log(`Admin account "${username}" created successfully.`);
    }
  } catch (error) {
    console.error('Failed to seed admin:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedAdmin();
