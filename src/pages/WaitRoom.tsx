import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Smile, Users, Copy, Share2, Trophy, ExternalLink, FlaskConical, Lock, ArrowRight, Medal, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/providers/AuthProvider';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useReferralCode } from '@/hooks/useReferralCode';
import { useBetaMode } from '@/hooks/useBetaMode';
import { LilyPadLogo } from '@/components/LilyPadLogo';
import { useSEO } from '@/hooks/useSEO';
import { WLCard } from '@/components/waitroom/WLCard';
import { WLCardArtwork } from '@/components/waitroom/WLCardArtwork';
import { Navbar } from '@/components/Navbar';
import { authUrl } from '@/lib/guestEntry';
import { useWhitelistEligibility } from '@/hooks/useWhitelistEligibility';
import { AccountWalletSteps } from '@/components/account/AccountWalletSteps';
import { AsciiBackground } from '@/components/waitroom/AsciiBackground';
import { SolanaWalletGuide } from '@/components/waitroom/SolanaWalletGuide';

interface ChatMessage {
  id: string;
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
  content: string;
  created_at: string;
}

export default function WaitRoom() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const messageInputRef = useRef<HTMLInputElement>(null);
  const [onlineCount, setOnlineCount] = useState(1);
  const [topReferrers, setTopReferrers] = useState<{ display_name: string | null; avatar_url: string | null; count: number }[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { profile } = useUserProfile();
  const { walletAddress } = useAuth();
  const { eligible: hasWhitelist, checking: checkingWhitelist, error: whitelistError } = useWhitelistEligibility();
  const { referralCode, referralCount, loading: refLoading } = useReferralCode();
  const { isBetaMode } = useBetaMode();
  const navigate = useNavigate();

  useSEO({ title: 'The Lily Pad - Wait Room', description: 'Hang out and chat while we get everything ready!' });

  // Fetch top 3 referrers for the leaderboard preview
  useEffect(() => {
    const fetchTop = async () => {
      const { data } = await (supabase.rpc as any)('get_referral_leaderboard', { limit_count: 3 });
      setTopReferrers(((data || []) as any[]).map(row => ({
        display_name: row.display_name ?? null,
        avatar_url: row.avatar_url ?? null,
        count: row.referral_count ?? 0,
      })));
    };
    fetchTop();
  }, []);

  // Fetch initial messages
  useEffect(() => {
    const fetchMessages = async () => {
      const { data } = await supabase
        .from('waitroom_messages')
        .select('*')
        .order('created_at', { ascending: true })
        .limit(100);
      if (data) setMessages(data as ChatMessage[]);
    };
    fetchMessages();
  }, []);

  // Realtime subscription
  useEffect(() => {
    const channel = supabase
      .channel('waitroom-chat')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'waitroom_messages' }, (payload) => {
        setMessages((prev) => [...prev, payload.new as ChatMessage]);
      })
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        setOnlineCount(Object.keys(state).length);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ user_id: profile?.user_id || 'anon', online_at: new Date().toISOString() });
        }
      });

    return () => { supabase.removeChannel(channel); };
  }, [profile?.user_id]);

  // Auto-scroll
  useEffect(() => {
    const viewport = scrollRef.current?.closest('[data-radix-scroll-area-viewport]');
    viewport?.scrollTo({ top: viewport.scrollHeight });
  }, [messages]);

  const insertEmoji = (emoji: string) => {
    const input = messageInputRef.current;
    const start = input?.selectionStart ?? newMessage.length;
    const end = input?.selectionEnd ?? start;
    const next = newMessage.slice(0, start) + emoji + newMessage.slice(end);
    if (next.length > 500) return;
    setNewMessage(next);
    setEmojiOpen(false);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const handleSend = async () => {
    if (!newMessage.trim() || !profile) return;
    setSending(true);
    try {
      await (supabase.from('waitroom_messages') as any).insert({
        user_id: profile.user_id,
        display_name: profile.display_name,
        avatar_url: profile.avatar_url,
        content: newMessage.trim(),
      });
      setNewMessage('');
    } catch (e: any) {
      toast.error('Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const affiliateLink = referralCode
    ? `${window.location.origin}/auth?ref=${referralCode}`
    : '';

  const copyAffiliateLink = () => {
    navigator.clipboard.writeText(affiliateLink);
    toast.success('Affiliate link copied!');
  };

  const shortWallet = (addr: string) => `${addr.slice(0, 4)}...${addr.slice(-4)}`;

  // The side menu and pop-ups live outside this page, so the dark screen is applied site-wide while it is open.
  useEffect(() => {
    document.documentElement.classList.add('waitroom-dark');
    return () => document.documentElement.classList.remove('waitroom-dark');
  }, []);

  return (
    <div className="waitroom-dark relative isolate min-h-screen bg-background text-foreground">
      <AsciiBackground />
      <Navbar />
      <main className="container mx-auto px-4 pt-24 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-12">

        {/* Beta Mode Banner */}
        <AnimatePresence>
          {isBetaMode && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="mb-6 max-w-6xl mx-auto"
            >
              <div className="relative overflow-hidden rounded-2xl border border-red-500/30 bg-gradient-to-r from-red-500/10 via-orange-500/5 to-red-500/10 p-4">
                {/* Animated shimmer */}
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-red-500/5 to-transparent animate-[shimmer_3s_ease-in-out_infinite] pointer-events-none" />
                <div className="relative flex items-center gap-4">
                  <div className="shrink-0 w-10 h-10 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center">
                    <FlaskConical className="w-5 h-5 text-red-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <Lock className="w-3.5 h-3.5 text-red-400" />
                      <span className="text-sm font-bold text-red-400 uppercase tracking-wider">Beta Access Only</span>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      Referrals and generators are open. Other areas are temporarily locked.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="max-w-6xl mx-auto mb-6 flex flex-wrap gap-3">
          <Button variant="outline" className="bg-card" onClick={() => navigate('/generators')}><FlaskConical className="w-4 h-4 mr-2" />Generators</Button>
          {!profile && <Button onClick={() => {
            try {
              window.__lovableEvents?.track?.('project.whitelist_claim_attempted', { entry_point: 'waitroom_join' });
            } catch { /* Continue sign-in when analytics is unavailable. */ }
            navigate(authUrl('/waitroom'));
          }}><Share2 className="w-4 h-4 mr-2" />Join referral program</Button>}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {/* Left sidebar - WL Card & Affiliate */}
          <div className="lg:col-span-1 space-y-4">
            {hasWhitelist && walletAddress ? <WLCard
              displayName={profile?.display_name || shortWallet(walletAddress || '')}
              avatarUrl={profile?.avatar_url || undefined}
              affiliateLink={affiliateLink}
              referralCount={referralCount}
              walletAddress={walletAddress}
              eligible={hasWhitelist}
            /> : <div className="border border-border rounded-lg overflow-hidden bg-card">
              <WLCardArtwork />
              <div className="p-5 space-y-4">
              <h2 className="text-xl font-semibold">Get your WL spot</h2>
              <p className="text-sm text-muted-foreground">Sign in with your email, connect your wallet, and save it to your account to join the whitelist.</p>
              {whitelistError && <p role="alert" className="text-sm text-destructive">Unable to confirm your wallet registration. Please try again.</p>}
              {checkingWhitelist && <p role="status" className="text-sm text-muted-foreground">Checking your wallet registration…</p>}
              <AccountWalletSteps inlineProfile returnTo="/waitroom" onSignInClick={() => {
                try {
                  window.__lovableEvents?.track?.('project.whitelist_claim_attempted', { entry_point: 'waitroom_wl' });
                } catch { /* Continue sign-in when analytics is unavailable. */ }
              }} />
              <SolanaWalletGuide />
              </div>
            </div>}

            {/* Affiliate section */}
            <Card className="border-border/50 bg-card/45">
              <CardContent className="p-4 space-y-3">
                <h3 className="font-semibold flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-primary" /> Share & Earn
                </h3>
                <p className="text-xs text-muted-foreground">
                  Share your affiliate link and earn rewards for every friend who joins The Lily Pad!
                </p>
                {hasWhitelist && affiliateLink && (
                  <div className="flex gap-2">
                    <Input value={affiliateLink} readOnly className="text-xs" />
                    <Button size="sm" variant="outline" onClick={copyAffiliateLink}>
                      <Copy className="w-3 h-3" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* ── Leaderboard Preview Card ─────────────────────────── */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
            >
              <Card className="border-yellow-500/20 bg-gradient-to-b from-yellow-500/5 to-card/50 overflow-hidden group cursor-pointer hover:border-yellow-500/40 transition-colors"
                onClick={() => navigate('/leaderboard')}
              >
                <CardContent className="p-4 space-y-3">
                  {/* Header */}
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold flex items-center gap-2 text-sm">
                      <Trophy className="w-4 h-4 text-yellow-400" />
                      Referral Leaderboard
                    </h3>
                    <Badge variant="outline" className="text-[10px] border-yellow-500/30 text-yellow-500 px-1.5 h-4">
                      LIVE
                    </Badge>
                  </div>

                  {/* Your rank chip */}
                  {referralCount > 0 && (
                    <div className="flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-lg px-3 py-2">
                      <Star className="w-3.5 h-3.5 text-primary shrink-0" />
                      <p className="text-xs font-medium">
                        You have <span className="text-primary font-bold">{referralCount} referral{referralCount !== 1 ? 's' : ''}</span>
                      </p>
                    </div>
                  )}

                  {/* Top 3 preview */}
                  {topReferrers.length > 0 ? (
                    <div className="space-y-1.5">
                      {topReferrers.map((entry, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <span className={`w-5 text-center text-xs font-bold shrink-0 ${
                            i === 0 ? 'text-yellow-400' : i === 1 ? 'text-gray-300' : 'text-amber-600'
                          }`}>
                            {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'}
                          </span>
                          <Avatar className="w-5 h-5 shrink-0">
                            <AvatarImage src={entry.avatar_url || undefined} />
                            <AvatarFallback className="text-[9px] bg-primary/20">
                              {(entry.display_name || '?')[0]?.toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span className="flex-1 text-xs truncate font-medium">
                            {entry.display_name || 'Lily Pad member'}
                          </span>
                          <span className="text-xs font-bold text-primary shrink-0">
                            {entry.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground text-center py-2">
                      No entries yet — be first! 🐸
                    </p>
                  )}

                  {/* CTA */}
                  <button
                    id="waitroom-view-leaderboard"
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-yellow-500/10 hover:bg-yellow-500/20 border border-yellow-500/20 hover:border-yellow-500/40 transition-all text-sm font-semibold text-yellow-500 group-hover:gap-3"
                    onClick={(e) => { e.stopPropagation(); navigate('/leaderboard'); }}
                  >
                    <Trophy className="w-4 h-4" />
                    View Full Leaderboard
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                  </button>
                </CardContent>
              </Card>
            </motion.div>

          </div>

          {/* Chat area */}
          <div className="lg:col-span-2 min-w-0">
            <Card aria-label="Wait room chat" className="border-border/50 bg-card/35 flex flex-col overflow-hidden h-[clamp(360px,65dvh,720px)] md:h-[max(400px,calc(100dvh-12rem))]">
              <div className="p-3 sm:p-4 shrink-0 border-b border-border/50 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <LilyPadLogo size={32} />
                  <div className="min-w-0">
                    <h2 className="font-bold text-base sm:text-lg">The Lily Pad Wait Room</h2>
                    <p className="text-xs text-muted-foreground">Hang out while we get everything ready 🐸</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground shrink-0">
                  <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                  <Users className="w-4 h-4" />
                  <span>{onlineCount} online</span>
                </div>
              </div>

              <ScrollArea className="flex-1 min-h-0">
                <div className="p-4 space-y-3">
                  {messages.length === 0 && (
                    <div className="text-center text-muted-foreground py-12">
                      <LilyPadLogo size={48} />
                      <p className="mt-4">No messages yet. Be the first to say hello! 👋</p>
                    </div>
                  )}
                  {messages.map((msg) => (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex items-start gap-3"
                    >
                      <Avatar className="w-8 h-8 shrink-0">
                        <AvatarImage src={msg.avatar_url || undefined} />
                        <AvatarFallback className="text-xs bg-primary/20">
                          {msg.display_name?.[0]?.toUpperCase() || '?'}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="font-semibold text-sm truncate">
                            {msg.display_name || 'Anonymous'}
                          </span>
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-sm text-foreground/90 break-words">{msg.content}</p>
                      </div>
                    </motion.div>
                  ))}
                  <div ref={scrollRef} />
                </div>
              </ScrollArea>

              <div className="p-3 sm:p-4 shrink-0 border-t border-border/50 bg-card">
                <form
                  onSubmit={(e) => { e.preventDefault(); handleSend(); }}
                  className="flex items-center gap-2"
                >
                  <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
                    <PopoverTrigger asChild>
                      <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label="Choose an emoji" title="Choose an emoji" disabled={sending}>
                        <Smile className="w-5 h-5" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent side="top" align="start" className="w-64 p-3" onCloseAutoFocus={(event) => event.preventDefault()}>
                      <div className="grid grid-cols-5 gap-1" aria-label="Basic emojis">
                        {['😀', '😂', '🥰', '😎', '🥳', '👋', '👍', '👏', '🙌', '🙏', '❤️', '🔥', '🎉', '🚀', '🐸'].map((emoji) => (
                          <Button key={emoji} type="button" variant="ghost" size="icon" className="text-xl" aria-label={`Insert ${emoji}`} onClick={() => insertEmoji(emoji)}>{emoji}</Button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                  <Input
                    ref={messageInputRef}
                    aria-label="Chat message"
                    className="min-w-0 flex-1 text-base md:text-sm"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Type a message..."
                    maxLength={500}
                    disabled={sending}
                  />
                  <Button type="submit" disabled={sending || !newMessage.trim()} size="icon" className="shrink-0" aria-label="Send message">
                    <Send className="w-4 h-4" />
                  </Button>
                </form>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
