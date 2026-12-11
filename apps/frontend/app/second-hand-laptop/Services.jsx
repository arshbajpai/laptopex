import { GBP_LISTINGS } from "@/config/gbp-listings";
import { fetchFromApi } from "@/utils/serverApi";
import { Photo, Icon, Heading } from "./UI";
import s from "./guide.module.css";

export async function reviews() {
  const source = await fetchFromApi("/api/google-reviews?limit=8&placement=home", {
    next: { revalidate: 3600 },
  }).catch(() => null);
  return (source?.reviews || [])
    .filter((r) => r.isApproved && r.text && r.rating > 0 && r.rating <= 5)
    .map(({ id, name, text, rating }) => ({ id, name, text, rating }));
}

export function Stores() {
  return (
    <section className={s.wrap} id="stores">
      <Heading label="Prefer to check before you buy?">Visit Our Stores</Heading>
      <div className={s.stores}>
        {["noida", "gurgaon", "bangalore"].map((key) => {
          const place = GBP_LISTINGS[key];
          const city = key[0].toUpperCase() + key.slice(1);
          const directions =
            "https://www.google.com/maps/dir/?api=1&destination=" +
            encodeURIComponent(place.name) +
            "&destination_place_id=" +
            place.placeId;
          return (
            <article key={key}>
              <h3>
                <Icon name="pin" size={22} />
                {city}
              </h3>
              <address>
                {place.streetAddress}, {place.addressLocality}, {place.addressRegion} {place.postalCode}
              </address>
              <p>
                {place.openingHours === "Mo-Sa 11:00-19:30"
                  ? "Mon–Sat · 11 am – 7:30 pm"
                  : place.openingHours}
              </p>
              <a className={s.link} href={"tel:" + place.telephone.replace(/-/g, "")}>
                <Icon name="phone" size={17} />
                Call store · {place.telephone}
              </a>
              <a
                className={s.secondary}
                href={directions}
                data-directions={city}
                target="_blank"
                rel="noreferrer"
              >
                Get directions <Icon name="arrow" size={17} />
              </a>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function Support({
  whatsapp = "https://wa.me/918826297962?text=Hi%20LaptopEx%2C%20I%20need%20help%20choosing%20a%20laptop",
}) {
  return (
    <section className={s.support}>
      <div className={s.wrap}>
        <div>
          <Heading label="Still have questions?">Talk to Our Laptop Expert</Heading>
          <div className={s.actions}>
            <a className={s.primary} data-laptopex-enquiry-trigger="1" href="/contact/">
              Get expert assistance <Icon name="arrow" />
            </a>
            <a
              href={whatsapp}
              className={s.link}
              data-laptopex-whatsapp-link="1"
              target="_blank"
              rel="noreferrer"
            >
              Chat on WhatsApp <Icon name="arrow" size={16} />
            </a>
          </div>
        </div>
        <Photo name="expert" alt="A shopper discussing laptop options by phone" />
      </div>
    </section>
  );
}
