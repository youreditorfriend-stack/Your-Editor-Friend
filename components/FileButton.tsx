import React, { useState } from 'react';
import { directLink, HasFile, openPaidFile } from '../src/lib/files';

// Free file: a plain link. Paid file: the server checks the payment first.
export const FileButton: React.FC<{ item: HasFile; className: string; children: React.ReactNode }> = ({ item, className, children }) => {
  const [busy, setBusy] = useState(false);
  const link = directLink(item);
  if (link) return <a href={link} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>;
  return (
    <button disabled={busy} className={`${className} disabled:opacity-60`}
      onClick={async () => { setBusy(true); await openPaidFile(item); setBusy(false); }}>{children}</button>
  );
};
