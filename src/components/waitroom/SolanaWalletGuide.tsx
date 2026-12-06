import { ChevronDown, ExternalLink, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import solanaLogo from '@/assets/chains/solana.svg';

export function SolanaWalletGuide() {
  return (
    <details className="border-t border-border pt-4">
      <summary className="flex cursor-pointer items-center gap-3 text-sm font-medium">
        <img src={solanaLogo} alt="Solana" className="h-6 w-7 shrink-0" />
        <span className="min-w-0 flex-1">New to Solana? Get a wallet</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </summary>
      <div className="mt-4 space-y-4 text-sm">
        <p className="text-muted-foreground">A Solana wallet holds your collectibles and lets you approve your wallet link. Choose an official download below.</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button variant="outline" className="border-border text-foreground" asChild><a href="https://phantom.com/download" target="_blank" rel="noopener noreferrer">Get Phantom <ExternalLink className="ml-2 h-4 w-4" /></a></Button>
          <Button variant="outline" className="border-border text-foreground" asChild><a href="https://solflare.com/download/" target="_blank" rel="noopener noreferrer">Get Solflare <ExternalLink className="ml-2 h-4 w-4" /></a></Button>
        </div>
        <ol className="list-decimal space-y-2 pl-5 text-muted-foreground">
          <li>Install the wallet on your phone or in your browser and create a wallet.</li>
          <li>Back up your recovery phrase privately. Never share it, including with The Lily Pad.</li>
          <li>Return here, sign in with email, connect your wallet, then approve the free Link wallet message.</li>
        </ol>
        <p className="flex gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0 text-primary" />Joining and linking are free. No SOL balance or purchase is needed. Reject any payment request for a whitelist spot.</p>
        <a className="inline-flex items-center gap-1 text-xs text-primary underline underline-offset-4" href="https://solana.com/learn" target="_blank" rel="noopener noreferrer">Learn about Solana <ExternalLink className="h-3 w-3" /></a>
      </div>
    </details>
  );
}