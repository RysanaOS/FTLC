// Each call gets its own locals
int factorial(int n) {
    if (n <= 1) return 1;
    return n * factorial(n - 1);
}

int main() {
    const auto n = 7;
    return factorial(n);
}
