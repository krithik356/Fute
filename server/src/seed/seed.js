// Idempotent: safe to run many times. Reads tenants from config/organisations.js.
// Existing records are left alone (it never overwrites passwords or versions).
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const env = require('../config/env');
const orgConfigs = require('../config/organisations');
const { Organisation, User, Project, DocumentVersion } = require('../models');

const SAMPLE_DIR = path.join(__dirname, '../../../sample-data');
const BCRYPT_ROUNDS = 12;

async function seedOrganisation(cfg) {
  const { slug, name, branding, approvalSettings } = cfg;
  const org =
    (await Organisation.findOne({ slug })) ||
    (await Organisation.create({ slug, name, branding, approvalSettings }));

  const users = [];
  for (const u of cfg.users) {
    const password = process.env[u.passwordEnv];
    if (!password) throw new Error(`Missing env var ${u.passwordEnv} for ${u.email}`);
    let user = await User.findOne({ email: u.email });
    if (!user) {
      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
      user = await User.create({
        orgId: org._id, name: u.name, email: u.email, role: u.role, department: u.department, passwordHash,
      });
    }
    users.push(user);
  }

  for (const p of cfg.projects) {
    const project =
      (await Project.findOne({ orgId: org._id, name: p.name })) ||
      (await Project.create({ orgId: org._id, name: p.name }));

    // Seed version 1 only if the project has none. Later versions come from real uploads.
    const hasVersion = await DocumentVersion.exists({ orgId: org._id, projectId: project._id });
    if (!hasVersion && p.sampleFile) {
      const content = fs.readFileSync(path.join(SAMPLE_DIR, p.sampleFile), 'utf8').trim();
      const uploader = users.find((x) => x.role === 'DESIGNER') || users[0];
      await DocumentVersion.create({
        orgId: org._id, projectId: project._id, versionNo: 1,
        filename: p.sampleFile, content, uploadedBy: uploader._id,
      });
    }
  }
  console.log(`Seeded ${name}: ${cfg.users.length} users, ${cfg.projects.length} project(s)`);
}

async function main() {
  await mongoose.connect(env.MONGODB_URI);
  await Promise.all(Object.values(mongoose.models).map((m) => m.init())); // build indexes
  for (const cfg of orgConfigs) await seedOrganisation(cfg);
  await mongoose.disconnect();
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
  });
}

module.exports = { seedOrganisation, main };
