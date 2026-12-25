import { Field } from './ui.jsx';

// The same list as CLINIC_KINDS on the server.
const KINDS = ['Family', 'Children', 'Dental', 'Eye', 'Skin', 'Women', 'ENT', 'Bones and joints', 'Other'];

export function ClinicFields({ fields, clinic = {} }) {
  return (
    <>
      <Field label="Clinic name" error={fields.name}><input name="name" maxLength={60} defaultValue={clinic.name} /></Field>
      <Field label="What kind of clinic?" error={fields.kind}>
        <select name="kind" defaultValue={clinic.kind ?? 'Family'}>{KINDS.map((kind) => <option key={kind}>{kind}</option>)}</select>
      </Field>
      <Field label="Address" error={fields.address}><input name="address" maxLength={140} defaultValue={clinic.address} /></Field>
      <div className="field-pair">
        <Field label="Area" error={fields.area}><input name="area" maxLength={40} defaultValue={clinic.area} /></Field>
        <Field label="City" error={fields.city}><input name="city" maxLength={40} defaultValue={clinic.city} /></Field>
      </div>
      <Field label="Clinic phone" error={fields.phone}><input name="phone" type="tel" maxLength={20} defaultValue={clinic.phone} /></Field>
    </>
  );
}
