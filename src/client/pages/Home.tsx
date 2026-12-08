export function Home() {
  return (
    <div className="stage-bg flex min-h-full flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="font-display text-5xl text-accent">ForumQuiz</h1>
      <p className="text-muted">Sei un giocatore? Entra in partita.</p>
      <a href="/play" className="btn btn-accent px-8 py-4 text-xl">Gioca</a>
    </div>
  );
}
