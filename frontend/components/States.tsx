export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <p className="display text-3xl">Something&rsquo;s not right</p>
      <p className="mt-3 text-sm text-muted">{message}</p>
      {retry && (
        <button onClick={retry} className="btn btn-line mt-6">
          Try again
        </button>
      )}
    </div>
  );
}

export function GridSkeleton({ n = 8 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i}>
          <div className="shimmer aspect-[4/5]" />
          <div className="shimmer mt-4 h-3 w-1/3" />
          <div className="shimmer mt-3 h-5 w-3/4" />
        </div>
      ))}
    </div>
  );
}

export function DemoNotice({ className = "" }: { className?: string }) {
  return (
    <p className={`text-[0.7rem] leading-relaxed text-muted ${className}`}>
      Demonstration content. Products, prices and imagery are fictional, and images are real-time renders of procedural 3D models.
    </p>
  );
}
