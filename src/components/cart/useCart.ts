"use client";

import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLocale } from "@/context/LocaleContext";
import type { CartData } from "@/lib/cartContract";
import { applyEdit, CartRequestError, EMPTY_CART, postCart, undoEdit, type CartEdit } from "@/lib/cartClient";
import { saveBrowsePicks } from "@/lib/browsePick";

export const CART_KEY = ["cart"] as const;

const DONE_TOAST = { add: "cart.toastAdded", move_to_cart: "cart.toastAdded", remove: "cart.toastRemoved", save_for_later: "cart.toastSaved" } as const;

/** The journey takes the cart's products from this tab, so each confirmed change is copied there. */
function mirrorToTab(cart: CartData) {
  const names = new Map(cart.priced ? [...cart.priced.lines, ...cart.priced.held].map((l) => [l.productId, l.productName]) : []);
  saveBrowsePicks(cart.items.map((id) => ({ productId: id, productName: names.get(id) ?? id })));
}

export function useCart() {
  const { t } = useLocale();
  const client = useQueryClient();

  const query = useQuery({
    queryKey: CART_KEY,
    queryFn: ({ signal }) => postCart({ op: "view" }, signal),
    staleTime: 30_000,
    // The tab's business answers may have changed since the last page.
    refetchOnMount: "always",
    retry: 1,
  });

  const mutation = useMutation({
    mutationKey: CART_KEY,
    // One at a time: each change is applied to the cart the previous one left.
    scope: { id: "cart" },
    mutationFn: (edit: CartEdit) => postCart({ op: edit.op, productId: edit.productId }),
    onMutate: async (edit: CartEdit) => {
      await client.cancelQueries({ queryKey: CART_KEY });
      const before = client.getQueryData<CartData>(CART_KEY) ?? EMPTY_CART;
      client.setQueryData<CartData>(CART_KEY, applyEdit(before, edit));
      return { before };
    },
    onError: (error, edit, context) => {
      if (context) client.setQueryData<CartData>(CART_KEY, (now) => undoEdit(now ?? EMPTY_CART, context.before, edit));
      const full = error instanceof CartRequestError && error.code === "CART_FULL";
      toast.error(t(full ? "cart.toastFull" : "cart.toastFailed"));
      void client.invalidateQueries({ queryKey: CART_KEY });
    },
    onSuccess: (cart, edit) => {
      // With another change still queued, its optimistic state must stay on screen.
      if (client.isMutating({ mutationKey: CART_KEY }) === 1) {
        client.setQueryData<CartData>(CART_KEY, cart);
        mirrorToTab(cart);
      }
      toast.success(t(DONE_TOAST[edit.op], { name: edit.productName }), { id: `cart-${edit.productId}` });
    },
  });

  const pending = useIsMutating({ mutationKey: CART_KEY }) > 0;

  return {
    cart: query.data,
    items: query.data?.items ?? [],
    isLoading: query.isPending,
    /** The cart could not be read and there is nothing to show. */
    failed: query.isError && query.data === undefined,
    retry: () => void query.refetch(),
    /** True while a change is on its way: totals on screen are not yet the server's. */
    pending,
    change: mutation.mutate,
  };
}
