// Count the primes up to 100
int prime(int n) {
    for (int d = 2; d * d <= n; d++) {
        if (n % d == 0) return 0;
    }
    return n >= 2;
}

int main(void) {
    int count = 0;
    for (int n = 1; n <= 100; n++) {
        count = count + prime(n);
    }
    return count;
}
