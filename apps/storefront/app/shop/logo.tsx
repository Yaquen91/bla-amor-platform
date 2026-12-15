import Image from 'next/image';
import Link from 'next/link';

export function StoreLogo() {
  return (
    <Link href="/" className="shop-brand" aria-label="Bla más Amor, inicio">
      <Image
        src="/marca/bla-mas-amor.jpg"
        alt=""
        width={225}
        height={147}
        unoptimized
      />
    </Link>
  );
}
