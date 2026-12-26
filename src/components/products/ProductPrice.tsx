import Price from "./Price";

export default function ProductPrice({
  price,
  originalPrice,
  discountPercent,
}: {
  price: number;
  originalPrice?: number;
  discountPercent?: number;
}) {
  return <Price price={price} originalPrice={originalPrice} discountPercent={discountPercent} size="card" />;
}
