import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Coins, ShieldCheck, Wallet, FlaskConical } from "lucide-react";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface RewardPoolPanelProps {
    chain?: 'solana' | 'monad';
}

/** The reward pool is held and paid in the chain's native coin; there is no platform token. */
export const RewardPoolPanel = ({ chain = 'solana' }: RewardPoolPanelProps) => {
    const { data: poolData } = useQuery({
        queryKey: ['buyback-pool-panel', chain],
        queryFn: async () => {
            // One pool record, in SOL; the table has no per-chain rows.
            if (chain !== 'solana') return null;
            const { data } = await (supabase.from('buyback_pool') as any)
                .select('*')
                .order('updated_at')
                .limit(1)
                .maybeSingle();
            return data as { pool_balance: number; accumulated_volume: number; buyback_threshold: number } | null;
        },
        refetchInterval: 30000,
    });

    const currency = chain === 'monad' ? 'MON' : 'SOL';
    const poolBalance = Number(poolData?.pool_balance) || 0;
    const accumulatedVolume = Number(poolData?.accumulated_volume) || 0;
    const threshold = Number(poolData?.buyback_threshold) || 0;
    const progress = threshold > 0 ? Math.min((accumulatedVolume / threshold) * 100, 100) : 0;

    return (
        <Card className="border-primary/50 bg-gradient-to-br from-background via-primary/5 to-background overflow-hidden relative">
            <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <div className="p-2 rounded-lg bg-primary/20">
                            <Coins className="w-6 h-6 text-primary" />
                        </div>
                        <div>
                            <CardTitle>{currency} Reward Pool</CardTitle>
                            <CardDescription>Rewards are held and paid in {currency} — there is no platform token</CardDescription>
                        </div>
                    </div>
                    <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30">
                        Paid in {currency}
                    </Badge>
                </div>
            </CardHeader>

            <CardContent className="space-y-6">
                <div>
                    <div className="flex items-end justify-between mb-2">
                        <div>
                            <p className="text-sm font-medium text-muted-foreground mb-1">In the pool</p>
                            <div className="text-3xl font-bold flex items-baseline gap-2">
                                <AnimatedCounter value={poolBalance} decimals={4} />
                                <span className="text-xl text-muted-foreground font-normal">{currency}</span>
                            </div>
                        </div>
                        {threshold > 0 && (
                            <div className="text-right">
                                <p className="text-xs text-muted-foreground">Trading volume this round</p>
                                <span className="text-lg font-bold text-primary">
                                    {accumulatedVolume.toLocaleString(undefined, { maximumFractionDigits: 2 })} / {threshold.toLocaleString()} {currency}
                                </span>
                            </div>
                        )}
                    </div>
                    {threshold > 0 && <Progress value={progress} className="h-3 bg-muted/50" />}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-4 rounded-xl bg-background border border-border/50">
                        <Wallet className="w-5 h-5 text-primary mb-2" />
                        <h4 className="font-semibold text-sm mb-1">Straight to your wallet</h4>
                        <p className="text-xs text-muted-foreground">
                            The top ten traders of each 30-day leaderboard share the payout by how much they traded, sent in {currency} once an admin approves it.
                        </p>
                    </div>
                    <div className="p-4 rounded-xl bg-background border border-border/50">
                        <ShieldCheck className="w-5 h-5 text-green-500 mb-2" />
                        <h4 className="font-semibold text-sm mb-1">No token to launch</h4>
                        <p className="text-xs text-muted-foreground">
                            The pool is never converted into another token, so its value is exactly the {currency} it holds.
                        </p>
                    </div>
                    <div className="p-4 rounded-xl bg-background border border-border/50">
                        <FlaskConical className="w-5 h-5 text-amber-500 mb-2" />
                        <h4 className="font-semibold text-sm mb-1">Tested before going live</h4>
                        <p className="text-xs text-muted-foreground">
                            {chain === 'monad'
                                ? 'Payments are tried on the test network first, using free test MON.'
                                : 'Payments are tried on Solana Devnet first, using free Devnet SOL.'}
                        </p>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
};
