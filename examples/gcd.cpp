// Euclid's algorithm
int gcd(int a, int b) {
    while (b != 0) {
        auto remainder = a % b;
        a = b;
        b = remainder;
    }
    return a;
}

int main() {
    const auto scale = 2 * 3;
    return gcd(14 * scale, 21 * scale);
}
