import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import Seo from '@/components/Seo';
import aboutBanner from '@/assets/about_banner.png';

const shop = (category: string) => `/shop?category=${encodeURIComponent(category)}`;

/** Business copy (2026-12-07). Each entry opens its shop category; custom work goes to Contact. */
const collection = [
  { label: 'Kutthuvilakku (Lamp)', to: shop('Puja Items') },
  { label: 'Kudam & Pooja Items', to: shop('Puja Items') },
  { label: 'Plates, Tumblers & Dinner Sets', to: shop('Silver Articles') },
  { label: 'Jug Sets & Bowl with Tray', to: shop('Silver Articles') },
  { label: 'Gift Articles in Silver', to: shop('Silver Articles') },
  { label: 'Customized Silver Products', to: '/contact' },
  { label: 'Kovil Work', to: shop('Puja Items') },
  { label: 'God Kavasam', to: shop('Puja Items') },
  { label: 'Silver Coins', to: shop('Coins') },
];

const About = () => (
  <div className="min-h-screen pt-24">
    <Seo
      title="About Us"
      description="KV Silver Zone celebrates the timeless elegance of silver — silver articles in wholesale and retail: lamps, pooja items, dinner sets, gift articles, kovil work, kavasam and silver coins."
    />
    <section className="bg-primary text-primary-foreground py-20">
      <div className="container mx-auto px-4 text-center">
        <h1 className="font-serif text-4xl md:text-5xl font-bold mb-6 text-white">Welcome to KV SILVER ZONE</h1>
        <p className="text-lg opacity-80 max-w-3xl mx-auto font-light leading-relaxed">
          At KV SILVER ZONE, we celebrate the timeless elegance and beauty of silver. Established with a passion for
          exquisite craftsmanship and exceptional quality, we supply silver articles in wholesale and retail.
        </p>
      </div>
    </section>

    <section className="py-16 md:py-24">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
          <div className="order-2 md:order-1">
            <img src={aboutBanner} alt="Silver craftsmanship" className="rounded-lg shadow-xl w-full h-[400px] object-cover" />
          </div>
          <div className="order-1 md:order-2 space-y-6">
            <h2 className="font-serif text-3xl md:text-4xl text-primary">Our Journey</h2>
            <p className="text-muted-foreground leading-relaxed">
              Our journey began with a vision to offer discerning individuals pieces that not only reflect their unique
              style but also endure as cherished heirlooms. Each item in our collection is carefully handpicked to
              ensure it meets our exacting standards for craftsmanship, design, and durability.
            </p>
            <p className="text-muted-foreground leading-relaxed">
              Beyond our commitment to offering exquisite silver pieces, we prioritize customer satisfaction above all
              else. Whatever you're searching for, our dedicated team is here to assist you every step of the way.
            </p>
          </div>
        </div>
      </div>
    </section>

    <section className="bg-secondary/30 py-16 md:py-24">
      <div className="container mx-auto px-4 text-center">
        <h2 className="font-serif text-3xl md:text-4xl text-primary mb-12">Our Collection & Services</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {collection.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              className="group flex items-center justify-between bg-background p-6 rounded-lg shadow-sm border border-border/50 hover:shadow-md hover:border-primary/40 transition"
            >
              <span className="text-primary font-medium tracking-wide text-left">{item.label}</span>
              <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </Link>
          ))}
        </div>
      </div>
    </section>

    <section className="py-20 text-center">
      <div className="container mx-auto px-4">
        <p className="max-w-3xl mx-auto text-xl text-muted-foreground font-light italic">
          "Thank you for visiting KV SILVER ZONE. We invite you to explore our collection and discover the perfect
          silver piece that speaks to you."
        </p>
      </div>
    </section>
  </div>
);

export default About;
