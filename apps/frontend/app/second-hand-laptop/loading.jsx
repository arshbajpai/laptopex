import s from "./guide.module.css";
export default function Loading() {
  return (
    <div role="status" aria-label="Loading laptops" className={s.loading}>
      <div />
      <div />
      <div />
    </div>
  );
}
