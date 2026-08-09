export default function BackgroundGradient() {
  return (
    <div aria-hidden className="fixed inset-0 -z-10 pointer-events-none app-background">
      <div className="absolute inset-0 app-background-glow" />
      <div className="absolute inset-0 app-background-grid" />
      <div className="absolute left-1/3 top-1/3 h-[500px] w-[500px] rounded-full app-background-orb" />
    </div>
  );
}
