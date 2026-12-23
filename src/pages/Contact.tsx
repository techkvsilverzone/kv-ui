import { useState } from 'react';
import { MapPin, Phone, Mail, Clock, Send, MessageCircle } from 'lucide-react';
import { STORE_PHONES, STORE_WHATSAPP_URL } from '@/lib/contact';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { contactService } from '@/services/contact';
import { validateForm, contactSchema, mobileInput } from '@/lib/validation';
import Seo from '@/components/Seo';

const Contact = () => {
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const result = validateForm(contactSchema, {
      name: formData.name,
      email: formData.email,
      phone: formData.phone,
      message: formData.message,
    });
    if (!result.success) {
      setErrors(result.errors);
      return;
    }
    setErrors({});

    setIsSubmitting(true);
    try {
      await contactService.sendEnquiry({
        name: formData.name,
        email: formData.email,
        subject: formData.subject || 'General Enquiry',
        message: formData.message,
        phone: formData.phone,
      });
      toast({
        title: 'Message Sent!',
        description: 'Our team will get back to you within 24 hours.',
      });
      setFormData({ name: '', email: '', phone: '', subject: '', message: '' });
    } catch (error: any) {
      toast({
        title: 'Message failed',
        description: error.message || 'Unable to send message right now.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const contactInfo: { icon: typeof Phone; title: string; details: string[]; links?: string[] }[] = [
    {
      icon: MapPin,
      title: 'Visit Us',
      details: ['14, Rajaram St, Gnanamoorthy Nagar Extension', 'Town Planning Colony, Ambattur', 'Chennai, Tamil Nadu 600053'],
    },
    {
      icon: Phone,
      title: 'Call Us',
      details: STORE_PHONES.map((p) => p.label),
      links: STORE_PHONES.map((p) => `tel:${p.tel}`),
    },
    {
      icon: MessageCircle,
      title: 'WhatsApp Us',
      details: ['Chat with us on WhatsApp'],
      links: [STORE_WHATSAPP_URL],
    },
    {
      icon: Mail,
      title: 'Email Us',
      details: ['kvszchennai@gmail.com'],
    },
    {
      icon: Clock,
      title: 'Working Hours',
      details: ['Mon - Sat: 10:00 AM - 8:00 PM', 'Sunday: Closed'],
    },
  ];

  return (
    <div className="min-h-screen pt-24">
      <Seo
        title="Contact Us"
        description="Get in touch with KV Silver Zone — visit our Chennai store, call us, or send a message. We respond within 24 hours."
      />
      {/* Hero */}
      <section className="bg-primary text-primary-foreground py-20">
        <div className="container mx-auto px-4 text-center">
          <h1 className="font-serif text-4xl md:text-5xl font-bold mb-6 text-white">
            Contact Support
          </h1>
          <p className="text-lg opacity-80 max-w-2xl mx-auto">
            Have questions? We're here to help. Reach out to our friendly support
            team and we'll get back to you as soon as possible.
          </p>
        </div>
      </section>

      {/* Contact Info */}
      <section className="py-16 bg-muted/50">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6">
            {contactInfo.map((info, index) => (
              <Card key={index} className="p-6 text-center card-hover">
                <div className="w-14 h-14 mx-auto rounded-full bg-accent/10 flex items-center justify-center mb-4">
                  <info.icon className="h-7 w-7 text-primary" />
                </div>
                <h3 className="font-serif text-lg font-semibold mb-2">{info.title}</h3>
                {info.details.map((detail, i) =>
                  info.links?.[i] ? (
                    <a
                      key={i}
                      href={info.links[i]}
                      {...(info.links[i].startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' })}
                      className="block text-sm text-muted-foreground hover:text-primary"
                    >
                      {detail}
                    </a>
                  ) : (
                    <p key={i} className="text-sm text-muted-foreground">{detail}</p>
                  ),
                )}
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Form */}
      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto">
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-12">
              {/* Form */}
              <div className="lg:col-span-3">
                <h2 className="font-serif text-3xl font-bold text-foreground mb-6">
                  Send Us a Message
                </h2>
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="name">Full Name</Label>
                      <Input
                        id="name"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder="Your name"
                        className="mt-1"
                        aria-invalid={!!errors.name}
                      />
                      {errors.name && <p className="text-xs text-destructive mt-1">{errors.name}</p>}
                    </div>
                    <div>
                      <Label htmlFor="email">Email Address</Label>
                      <Input
                        id="email"
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="your@email.com"
                        className="mt-1"
                        aria-invalid={!!errors.email}
                      />
                      {errors.email && <p className="text-xs text-destructive mt-1">{errors.email}</p>}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="phone">Phone Number</Label>
                      <Input
                        id="phone"
                        value={formData.phone}
                        inputMode="numeric"
                        onChange={(e) => setFormData({ ...formData, phone: mobileInput(e.target.value) })}
                        placeholder="+91 98765 43210"
                        className="mt-1"
                        aria-invalid={!!errors.phone}
                      />
                      {errors.phone && <p className="text-xs text-destructive mt-1">{errors.phone}</p>}
                    </div>
                    <div>
                      <Label htmlFor="subject">Subject</Label>
                      <Select
                        value={formData.subject}
                        onValueChange={(value) => setFormData({ ...formData, subject: value })}
                      >
                        <SelectTrigger className="mt-1">
                          <SelectValue placeholder="Select a topic" />
                        </SelectTrigger>
                        <SelectContent className="bg-card">
                          <SelectItem value="order">Order Inquiry</SelectItem>
                          <SelectItem value="customize">Customize Product</SelectItem>
                          <SelectItem value="product">Product Question</SelectItem>
                          <SelectItem value="savings">Savings Scheme</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="message">Message</Label>
                    <Textarea
                      id="message"
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      placeholder="Tell us how we can help..."
                      rows={5}
                      className="mt-1"
                      aria-invalid={!!errors.message}
                    />
                    {errors.message && <p className="text-xs text-destructive mt-1">{errors.message}</p>}
                  </div>
                  <Button type="submit" size="lg" className="btn-shine" disabled={isSubmitting}>
                    {isSubmitting ? 'Sending...' : 'Send Message'}
                    <Send className="ml-2 h-5 w-5" />
                  </Button>
                </form>
              </div>

              {/* Quick Help */}
              <div className="lg:col-span-2">
                <h2 className="font-serif text-3xl font-bold text-foreground mb-6">
                  Quick Help
                </h2>
                <div className="space-y-8">
                  <div>
                    <h3 className="text-xl font-serif mb-6">Store Information</h3>
                    <div className="space-y-6">
                      <div className="flex items-start gap-4">
                        <MapPin className="h-5 w-5 text-primary mt-1" />
                        <div>
                          <h4 className="font-medium mb-1">Visit Us</h4>
                          <p className="text-muted-foreground text-sm leading-relaxed">
                            14, Rajaram St,<br />
                            Gnanamoorthy Nagar Extension,<br />
                            Town Planning Colony, Ambattur,<br />
                            Chennai, Tamil Nadu 600053
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-4">
                        <Phone className="h-5 w-5 text-primary mt-1" />
                        <div>
                          <h4 className="font-medium mb-1">Call Us</h4>
                          {STORE_PHONES.map((p) => (
                            <a key={p.tel} href={`tel:${p.tel}`} className="block text-muted-foreground text-sm hover:text-primary">
                              {p.label}
                            </a>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-start gap-4">
                        <MessageCircle className="h-5 w-5 text-primary mt-1" />
                        <div>
                          <h4 className="font-medium mb-1">WhatsApp Us</h4>
                          <a href={STORE_WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="text-muted-foreground text-sm hover:text-primary">
                            Chat on WhatsApp: (+91) 88256 49680
                          </a>
                        </div>
                      </div>

                      <div className="flex items-start gap-4">
                        <Mail className="h-5 w-5 text-primary mt-1" />
                        <div>
                          <h4 className="font-medium mb-1">Email Us</h4>
                          <p className="text-muted-foreground text-sm">
                            kvszchennai@gmail.com
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Map Section */}
      <section className="h-[450px] w-full bg-muted">
        <iframe
          src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3885.7411089888187!2d80.16632827676737!3d13.115580411701902!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3a5263001ad09bd1%3A0x3ff0b471fab1e15f!2sKv%20silver%20zone!5e0!3m2!1sen!2sin!4v1769663034613!5m2!1sen!2sin"
          width="100%"
          height="100%"
          style={{ border: 0 }}
          allowFullScreen={true}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          title="KV Silver Zone Location"
        />
      </section>
    </div>
  );
};

export default Contact;
