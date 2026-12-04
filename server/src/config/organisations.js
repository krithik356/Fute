// Tenants are DATA, not code. To add an organisation: append an entry here,
// add its SEED_PASSWORD_* variables to .env, and run `npm run seed`.
// Passwords are never written here - only the NAME of the env var that holds each one.
const { ROLES } = require('../constants');

module.exports = [
  {
    slug: 'alpha',
    name: 'Alpha',
    branding: { primaryColor: '#1f6feb', logoText: 'ALPHA', tagline: 'Building Cedar Heights' },
    approvalSettings: { requireComment: true },
    projects: [{ name: 'Project A', sampleFile: 'alpha-project-a-v1.txt' }],
    users: [
      { name: 'Alpha Designer', email: 'designer@alpha.example.test', role: ROLES.DESIGNER, department: 'Design', passwordEnv: 'SEED_PASSWORD_ALPHA_DESIGNER' },
      { name: 'Alpha Reviewer', email: 'reviewer@alpha.example.test', role: ROLES.REVIEWER, department: 'Management', passwordEnv: 'SEED_PASSWORD_ALPHA_REVIEWER' },
      { name: 'Alpha Marketing', email: 'marketing@alpha.example.test', role: ROLES.MARKETING, department: 'Marketing', passwordEnv: 'SEED_PASSWORD_ALPHA_MARKETING' },
      // Alerts are routed by department. The AI tags buyer-facing date/price changes as "Sales",
      // so a Sales user is needed for those alerts to have a recipient.
      { name: 'Alpha Sales', email: 'sales@alpha.example.test', role: ROLES.MARKETING, department: 'Sales', passwordEnv: 'SEED_PASSWORD_ALPHA_SALES' },
    ],
  },
  {
    slug: 'beta',
    name: 'Beta',
    branding: { primaryColor: '#2da44e', logoText: 'BETA', tagline: 'Building Maple Court' },
    approvalSettings: { requireComment: true },
    projects: [{ name: 'Project B', sampleFile: 'beta-project-b-v1.txt' }],
    users: [
      { name: 'Beta Reviewer', email: 'reviewer@beta.example.test', role: ROLES.REVIEWER, department: 'Management', passwordEnv: 'SEED_PASSWORD_BETA_REVIEWER' },
    ],
  },
];
