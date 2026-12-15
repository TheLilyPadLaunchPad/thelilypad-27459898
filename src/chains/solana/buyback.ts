/**
 * Solana reward pool. Rewards and buybacks are held and paid in native SOL;
 * the pool is never swapped into another token.
 */

import { PublicKey, Connection, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { PLATFORM_WALLETS } from '@/config/treasury';

const BUYBACK_POOL = new PublicKey(PLATFORM_WALLETS.solana.buybackPool);

/** SOL balance of the reward pool wallet. */
export async function getBuybackPoolBalance(connection: Connection): Promise<number> {
    const balance = await connection.getBalance(BUYBACK_POOL);
    return balance / LAMPORTS_PER_SOL;
}
