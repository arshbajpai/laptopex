export default function HeroSection({
  title,
  subtitle,
  buttonText,
  buttonLink,
  backgroundImage,
}) {
  if (!title && !subtitle) {
    return null;
  }

  return (
    <section
      className="rounded-2xl bg-cover bg-center bg-no-repeat px-6 py-16 text-white md:px-12"
      style={
        backgroundImage
          ? {
              backgroundImage: `linear-gradient(rgba(0,0,0,0.65), rgba(0,0,0,0.65)), url(${backgroundImage})`,
            }
          : { backgroundColor: "#111827" }
      }
    >
      <div className="mx-auto max-w-5xl">
        {title ? <h1 className="text-3xl font-bold md:text-5xl">{title}</h1> : null}
        {subtitle ? <p className="mt-4 max-w-2xl text-base text-slate-100">{subtitle}</p> : null}
        {buttonText && buttonLink ? (
          <a
            href={buttonLink}
            className="mt-8 inline-flex rounded-lg bg-white px-5 py-3 text-sm font-semibold text-slate-900"
          >
            {buttonText}
          </a>
        ) : null}
      </div>
    </section>
  );
}
