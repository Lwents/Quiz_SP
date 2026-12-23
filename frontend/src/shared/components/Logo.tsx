interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizes = {
  sm: 'gap-1.5 text-[21px] [&>img]:size-8',
  md: 'gap-1.5 text-[21px] [&>img]:size-8 sm:gap-2 sm:text-[25px] sm:[&>img]:size-[37px]',
  lg: 'gap-2.5 text-3xl [&>img]:size-12',
};

export function Logo({ size = 'md', className = '' }: LogoProps) {
  return (
    <span className={`inline-flex select-none items-center align-middle font-[850] leading-none tracking-[-0.055em] text-[#0d2141] ${sizes[size]} ${className}`}>
      <img src="/logo.svg?v=3" width="40" height="40" alt="" className="shrink-0" />
      Lwent
    </span>
  );
}
