export function SetupNotice({ detail }: { detail?: string }) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
      <p className="font-semibold">The database is not set up yet</p>
      <p className="mt-1 text-sm">
        Supabase is reachable, but the app&apos;s tables do not exist. Connect the Supabase project to the
        GitHub repo (or paste the files in <code>supabase/migrations</code> into the Supabase SQL editor, in
        order), then reload this page.
      </p>
      {detail ? <p className="mt-2 text-xs opacity-70">Details: {detail}</p> : null}
    </div>
  );
}
