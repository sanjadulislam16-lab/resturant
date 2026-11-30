import { AnimatePresence, motion } from 'motion/react';
import { X, Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LIQUID_DRAWER_VARIANTS, LIQUID_SPRING } from '../utils/motionPresets';
import { formatItemSelectionsSummary } from '../utils/orderMath';
import { DishImage } from './DishImage';
import { QuantityStepper } from './QuantityStepper';

export function CartDrawer() {
  const {
    cart,
    cartOpen,
    setCartOpen,
    updateCartQuantity,
    removeFromCart,
    navigate,
    restaurant,
    activeTableLock,
    preferredOrderType,
  } = useApp();

  const symbol = restaurant?.currencySymbol || '$';
  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  return (
    <AnimatePresence>
      {cartOpen && (
        <motion.div
          key="cart-drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex justify-end bg-[#0D1B16]/50 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping cart"
        >
          <motion.div
            key="cart-drawer-panel"
            variants={LIQUID_DRAWER_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="liquid-glass-elevated text-[#143326] w-full max-w-md h-full flex flex-col border-l border-white/80"
          >
            <div className="px-6 py-5 border-b border-[#E0E3D9] flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold tracking-tight font-display">Your Order Cart</h2>
                <p className="text-xs text-[#5A6860] mt-0.5">
                  {activeTableLock
                    ? `Dine-In · ${activeTableLock.label}`
                    : preferredOrderType === 'delivery'
                      ? 'Online Delivery'
                      : 'Takeaway Pickup'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close cart drawer"
                className="w-9 h-9 rounded-lg border border-[#E0E3D9] flex items-center justify-center hover:bg-[#EFF1EB] text-[#143326]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {cart.length === 0 ? (
                <div className="text-center py-16">
                  <ShoppingBag className="w-10 h-10 text-[#C6CCC0] mx-auto mb-3" />
                  <p className="text-sm font-semibold text-[#143326]">Your cart is empty</p>
                  <p className="text-xs text-[#5A6860] mt-1 mb-5">
                    Explore our wood-fired menu and customize your dishes.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate('menu');
                    }}
                    className="px-5 py-2.5 rounded-xl bg-[#9E2A2B] text-white text-sm font-medium hover:bg-[#822021]"
                  >
                    Browse Menu
                  </button>
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {cart.map((item) => (
                    <motion.div
                      key={item.cartKey}
                      layout
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      transition={LIQUID_SPRING}
                      className="flex gap-3.5 pb-4 border-b border-[#143326]/10"
                    >
                      <DishImage
                        src={item.foodItem.imageUrl}
                        alt={item.foodItem.name}
                        className="w-18 h-18 rounded-xl object-cover shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#143326] leading-snug">
                            {item.foodItem.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.cartKey)}
                            aria-label={`Remove ${item.foodItem.name}`}
                            className="text-[#8E9C94] hover:text-[#9E2A2B] p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs text-[#5A6860] mt-0.5">
                          {formatItemSelectionsSummary(item)}
                        </p>
                        {item.specialInstructions && (
                          <p className="text-xs text-[#9E2A2B] mt-1 italic">"{item.specialInstructions}"</p>
                        )}
                        <div className="flex items-center justify-between mt-3">
                          <QuantityStepper
                            quantity={item.quantity}
                            onDecrement={() => updateCartQuantity(item.cartKey, -1)}
                            onIncrement={() => updateCartQuantity(item.cartKey, 1)}
                            itemName={item.foodItem.name}
                            size="sm"
                          />
                          <span className="text-sm font-mono font-semibold tabular-nums text-[#143326]">
                            {symbol}{(item.unitPrice * item.quantity).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-6 border-t border-white/75 bg-white/70 backdrop-blur-xl space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#5A6860]">Items Subtotal</span>
                  <span className="font-mono font-bold text-[#143326] tabular-nums">
                    {symbol}{subtotal.toFixed(2)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate('cart');
                    }}
                    className="py-3 px-4 rounded-xl liquid-glass text-[#143326] text-sm font-semibold hover:bg-white/95"
                  >
                    Full Cart
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate('checkout');
                    }}
                    className="liquid-specular-sweep py-3 px-4 rounded-xl liquid-glass-crimson hover:brightness-110 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Checkout</span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
