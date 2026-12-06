import { ProductImage } from "@/components/products/product-image";

export function EquipmentThumbnail({
  src,
  name,
}: {
  src?: string | null;
  name: string;
}) {
  return (
    <span className="relative size-10 shrink-0 overflow-hidden rounded-lg border border-slate-200/80 bg-white">
      <ProductImage
        compact
        name={name}
        src={src}
        role="thumbnail"
        sizes="40px"
      />
    </span>
  );
}
