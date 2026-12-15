import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { supabase } from "@/integrations/supabase/client";
import { useWallet } from "@/providers/WalletProvider";
import { createMemoInstruction } from "@/lib/solanaProtocol";
import { listingNetworkForWallet } from "@/lib/marketplaceNetwork";
import { toast } from "sonner";
import { Loader2, Trophy } from "lucide-react";

interface PayoutItem { rank: number; user_id: string; wallet_address: string; lamports: string | number; weighted_volume: number }
interface PayoutBatch {
  id: string; network: "mainnet" | "devnet"; status: "pending" | "submitted" | "paid" | "cancelled";
  total_lamports: string | number; created_at: string; paid_at: string | null; tx_signature: string | null;
  reward_payout_items: PayoutItem[];
}
interface Preview { winners: PayoutItem[]; skipped: { user_id: string; reason: string }[]; problem: string | null; totalLamports: string }

const STATUS_LABEL: Record<PayoutBatch["status"], string> = {
  pending: "Waiting for approval", submitted: "Sent — confirming", paid: "Paid", cancelled: "Cancelled",
};
const sol = (lamports: string | number) => (Number(lamports) / 1e9).toLocaleString(undefined, { maximumFractionDigits: 6 });
const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;
const networkLabel = (n: string) => (n === "devnet" ? "Devnet test" : "Mainnet");
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("reward-payouts", { body });
  if (error) {
    let message = error.message;
    try { const ctx = await (error as any).context?.json?.(); if (ctx?.error) message = ctx.error; } catch { /* keep message */ }
    throw new Error(message);
  }
  if (!data?.ok) throw new Error(data?.error || "Request failed");
  return data;
}

/** Admin-only: save a SOL payout for the leaderboard's top ten, then approve it from a wallet. */
export function RewardPayoutsCard() {
  const qc = useQueryClient();
  const { network: walletNetwork, getSolanaProvider } = useWallet();
  const [amount, setAmount] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  let network: "mainnet" | "devnet" | null = null;
  try { network = listingNetworkForWallet(walletNetwork); } catch { network = null; }

  const { data, isLoading, error } = useQuery({
    queryKey: ["reward-payouts"],
    queryFn: () => call({ action: "list" }) as Promise<{ poolSol: string; poolWallet: string; batches: PayoutBatch[] }>,
    refetchInterval: 20000,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["reward-payouts"] });

  const run = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    try { await work(); } catch (e) { toast.error((e as Error).message || "Something went wrong"); } finally { setBusy(null); refresh(); }
  };

  const showPreview = () => run("preview", async () => {
    setPreview(await call({ action: "preview", network, totalSol: amount.trim() }));
  });

  const save = () => run("save", async () => {
    await call({ action: "propose", network, totalSol: amount.trim() });
    setPreview(null);
    setAmount("");
    toast.success("Payout saved. Approve it below to send the SOL.");
  });

  const report = (res: { status: string; message?: string }) => {
    if (res.status === "paid") toast.success("Payout confirmed — every winner received their SOL.");
    else if (res.message) toast.info(res.message);
    else toast.info("Sent. The network is still confirming it — use Check payment in a moment.");
  };

  const approve = (batch: PayoutBatch) => run(batch.id, async () => {
    const provider = getSolanaProvider();
    if (!provider?.publicKey) throw new Error("Connect the paying Solana wallet first.");
    if (network !== batch.network) throw new Error(`This payout is on ${networkLabel(batch.network)}. Switch your wallet to that network before approving.`);
    const prep = await call({ action: "prepare", batchId: batch.id, payer: provider.publicKey.toBase58() });
    const tx = new Transaction();
    for (const t of prep.transfers) {
      tx.add(SystemProgram.transfer({ fromPubkey: provider.publicKey, toPubkey: new PublicKey(t.address), lamports: BigInt(t.lamports) }));
    }
    tx.add(createMemoInstruction(prep.memo));
    tx.recentBlockhash = prep.blockhash;
    tx.lastValidBlockHeight = prep.lastValidBlockHeight;
    tx.feePayer = provider.publicKey;
    const signed = await provider.signTransaction(tx);
    if (!signed.signature) throw new Error("Your wallet did not approve the payout.");
    report(await call({ action: "submit", batchId: batch.id, transaction: toBase64(signed.serialize()) }));
  });

  const check = (batch: PayoutBatch) => run(batch.id, async () => report(await call({ action: "check", batchId: batch.id })));
  const cancel = (batch: PayoutBatch) => run(batch.id, async () => {
    await call({ action: "cancel", batchId: batch.id });
    toast.success("Payout cancelled. No SOL was sent.");
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Trophy className="h-5 w-5 text-primary" /> Top trader payouts</CardTitle>
        <CardDescription>
          The top ten traders of the last 30 days share each payout by how much they traded, paid in SOL. Nothing is
          sent until you approve it in your wallet.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {error && <Alert variant="destructive"><AlertDescription>{(error as Error).message}</AlertDescription></Alert>}
        {!network && (
          <Alert><AlertDescription>Payouts run on Solana Mainnet, or Devnet for testing. Switch your wallet to one of those.</AlertDescription></Alert>
        )}

        <div className="rounded-lg border p-4 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[160px] max-w-xs">
              <Label htmlFor="payout-amount" className="text-xs">Payout amount (SOL)</Label>
              <Input id="payout-amount" inputMode="decimal" placeholder="1.5" value={amount}
                onChange={(e) => { setAmount(e.target.value); setPreview(null); }} />
            </div>
            <Button variant="outline" onClick={showPreview} disabled={!network || !amount.trim() || busy !== null}>
              {busy === "preview" && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Preview winners
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {network === "devnet"
              ? "Devnet test: paid with free Devnet SOL from your connected wallet. The reward pool total is not changed."
              : `Real payout: limited to the ${Number(data?.poolSol ?? 0).toLocaleString(undefined, { maximumFractionDigits: 4 })} SOL in the reward pool and sent from the pool wallet${data?.poolWallet ? ` (${short(data.poolWallet)})` : ""}.`}
          </p>

          {preview && (
            <div className="space-y-3">
              {preview.winners.length > 0 && <PayoutRows items={preview.winners} />}
              {preview.skipped.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Left out {preview.skipped.length} account{preview.skipped.length === 1 ? "" : "s"}: no wallet linked to the
                  account, it is your own account, or its share would be too small to send.
                </p>
              )}
              {preview.problem
                ? <Alert><AlertDescription>{preview.problem}</AlertDescription></Alert>
                : <Button onClick={save} disabled={busy !== null}>
                    {busy === "save" && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Save payout for approval
                  </Button>}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold">Payout rounds</h3>
          {isLoading ? <Loader2 className="h-5 w-5 animate-spin" />
            : !data?.batches.length ? <p className="text-sm text-muted-foreground">No payouts yet.</p>
            : data.batches.map((batch) => (
              <div key={batch.id} className="rounded-lg border p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold">
                    {sol(batch.total_lamports)} SOL{" "}
                    <Badge variant={batch.status === "paid" ? "default" : batch.status === "cancelled" ? "secondary" : "outline"}>
                      {STATUS_LABEL[batch.status]}
                    </Badge>{" "}
                    <Badge variant="outline">{networkLabel(batch.network)}</Badge>
                  </div>
                  <span className="text-xs text-muted-foreground">{new Date(batch.paid_at ?? batch.created_at).toLocaleString()}</span>
                </div>
                <PayoutRows items={[...batch.reward_payout_items].sort((a, b) => a.rank - b.rank)} />
                {batch.tx_signature && <p className="text-xs text-muted-foreground font-mono break-all">Transaction: {batch.tx_signature}</p>}
                {batch.status === "pending" && (
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => approve(batch)} disabled={busy !== null}>
                      {busy === batch.id && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Approve and pay
                    </Button>
                    <Button variant="outline" onClick={() => cancel(batch)} disabled={busy !== null}>Cancel</Button>
                  </div>
                )}
                {batch.status === "submitted" && (
                  <Button variant="outline" onClick={() => check(batch)} disabled={busy !== null}>
                    {busy === batch.id && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Check payment
                  </Button>
                )}
              </div>
            ))}
        </div>
      </CardContent>
    </Card>
  );
}

function PayoutRows({ items }: { items: PayoutItem[] }) {
  const total = items.reduce((sum, item) => sum + Number(item.lamports), 0);
  return (
    <ul className="space-y-1 text-sm">
      {items.map((item) => (
        <li key={item.rank} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2">
          <span>#{item.rank} <span className="font-mono text-xs text-muted-foreground">{short(item.wallet_address)}</span></span>
          <span className="font-medium">
            {sol(item.lamports)} SOL{" "}
            <span className="text-xs text-muted-foreground">({total > 0 ? ((Number(item.lamports) / total) * 100).toFixed(1) : "0"}% of volume)</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
