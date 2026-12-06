/** Renders a catalog sentence with its {email} placeholder in bold. */
export default function WithEmail({ template, email }: { template: string; email: string }): JSX.Element {
  const [before = '', after = ''] = template.split('{email}');
  return (
    <>
      {before}
      <strong>{email}</strong>
      {after}
    </>
  );
}
