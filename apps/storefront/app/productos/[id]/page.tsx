import { ProductDetails } from './product-details';

export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProductDetails key={id} id={id} />;
}
