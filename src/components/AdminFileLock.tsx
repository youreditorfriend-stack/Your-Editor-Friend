import { useState } from "react";
import { adminApi } from "../lib/adminFiles";
import { Button, useConfirm } from "./admin/ui";

// Paid download links: hide them from the public store data, then replace them with new ones.
export function AdminFileLock() {
  const confirmDialog = useConfirm();
  const [out, setOut] = useState("");
  const run = async (action: string, go: boolean, ask?: string) => {
    if (ask && !(await confirmDialog({ title: ask, confirmLabel: "Yes" }))) return;
    setOut("Working…");
    try { setOut(JSON.stringify(await adminApi(action, { go }), null, 1)); } catch (e: any) { setOut(e.message || "Failed"); }
  };
  return (
    <div className="mt-10 space-y-3">
      <h2 className="text-xl font-extrabold tracking-tight">Paid file lock</h2>
      <p className="text-sm text-zinc-400">Only people who paid get the link of a paid file. Check first: it changes nothing.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => run("lock-files", false)}>Check</Button>
        <Button onClick={() => run("lock-files", true, "Hide the links of all paid files?")}>Hide paid links</Button>
        <Button onClick={() => run("renew-files", true, "Make new links for all paid files? The old links keep working until you delete the old files.")}>Make new links</Button>
      </div>
      {out && <pre role="status" className="whitespace-pre-wrap rounded-xl border border-white/10 bg-[#131313] p-3 text-sm text-zinc-300">{out}</pre>}
    </div>
  );
}
