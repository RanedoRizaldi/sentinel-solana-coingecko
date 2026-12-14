'use strict';
// Agent configuration (non-secret). Secrets live only in .env / environment.
require('../lib/env');
module.exports = {
  network: 'solana',
  tickSeconds: Number(process.env.TICK_SECONDS || 300),
  rpcUrl: process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com',
  keypairPath: process.env.SOLANA_KEYPAIR_PATH || './devnet-keypair.json',
};
