import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { BUYER_ID_THRESHOLD, type BuyerTaxIdForm } from '@/lib/buyerTaxId';

/** PAN (individual) or GSTIN + company name (company), required on bills above ₹50,000. */
const BuyerTaxIdFields = ({
  value,
  onChange,
  errors = {},
  idPrefix = 'buyer',
}: {
  value: BuyerTaxIdForm;
  onChange: (next: BuyerTaxIdForm) => void;
  errors?: Partial<Record<keyof BuyerTaxIdForm, string>>;
  idPrefix?: string;
}) => (
  <div className="space-y-3">
    <p className="text-sm text-muted-foreground">
      Bills above ₹{BUYER_ID_THRESHOLD.toLocaleString('en-IN')} need the buyer's PAN, or the GSTIN for a company.
    </p>
    <RadioGroup
      className="flex gap-6"
      value={value.type}
      onValueChange={(type) => onChange({ ...value, type: type as BuyerTaxIdForm['type'] })}
    >
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <RadioGroupItem value="INDIVIDUAL" id={`${idPrefix}-individual`} /> Individual
      </label>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <RadioGroupItem value="COMPANY" id={`${idPrefix}-company`} /> Company
      </label>
    </RadioGroup>
    {value.type === 'INDIVIDUAL' ? (
      <div>
        <Label htmlFor={`${idPrefix}-pan`}>PAN</Label>
        <Input
          id={`${idPrefix}-pan`}
          className="mt-1 uppercase"
          maxLength={12}
          placeholder="ABCDE1234F"
          value={value.pan}
          onChange={(e) => onChange({ ...value, pan: e.target.value })}
          aria-invalid={!!errors.pan}
        />
        {errors.pan && <p className="mt-1 text-xs text-destructive">{errors.pan}</p>}
      </div>
    ) : (
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${idPrefix}-company-name`}>Company name</Label>
          <Input
            id={`${idPrefix}-company-name`}
            className="mt-1"
            maxLength={200}
            value={value.company}
            onChange={(e) => onChange({ ...value, company: e.target.value })}
            aria-invalid={!!errors.company}
          />
          {errors.company && <p className="mt-1 text-xs text-destructive">{errors.company}</p>}
        </div>
        <div>
          <Label htmlFor={`${idPrefix}-gstin`}>GSTIN</Label>
          <Input
            id={`${idPrefix}-gstin`}
            className="mt-1 uppercase"
            maxLength={17}
            placeholder="33ABCDE1234F1Z5"
            value={value.gstin}
            onChange={(e) => onChange({ ...value, gstin: e.target.value })}
            aria-invalid={!!errors.gstin}
          />
          {errors.gstin && <p className="mt-1 text-xs text-destructive">{errors.gstin}</p>}
        </div>
      </div>
    )}
  </div>
);

export default BuyerTaxIdFields;
