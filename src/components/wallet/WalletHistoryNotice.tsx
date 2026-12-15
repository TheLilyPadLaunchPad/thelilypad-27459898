import { Link } from 'react-router-dom';

export function WalletHistoryNotice({ message }: { message: string }) {
  return (
    <div role="status" className="text-center py-8 text-muted-foreground">
      <p>{message}</p>
      <Link className="inline-block mt-3 text-primary underline" to="/profile/settings">Profile settings</Link>
    </div>
  );
}