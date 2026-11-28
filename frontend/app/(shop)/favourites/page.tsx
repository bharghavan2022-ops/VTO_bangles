import { Suspense } from "react";
import { FavouritesClient } from "./FavouritesClient";

export const metadata = { title: "Favourites" };

export default function FavouritesPage() {
  return (
    <Suspense>
      <FavouritesClient />
    </Suspense>
  );
}
