package withoutc.chongchong.support.query;

import java.lang.reflect.InvocationHandler;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.function.Predicate;
import javax.sql.DataSource;

// HTTP 요청 스레드에서 DB로 보낸 SQL 실행 호출을 기록한다. 배치는 executeBatch 한 번을 1회로 센다.
public class SqlStatementCounter {

    private static final String REQUEST_THREAD_PREFIX = "http-nio";

    private final List<String> executedSql = new ArrayList<>();

    public synchronized void clear() {
        executedSql.clear();
    }

    public synchronized List<String> executedSql() {
        return List.copyOf(executedSql);
    }

    public synchronized int count() {
        return executedSql.size();
    }

    public synchronized long countMatching(Predicate<String> condition) {
        return executedSql.stream().filter(condition).count();
    }

    public static Predicate<String> touchesAnyTable(String... tables) {
        return sql -> {
            String lower = sql.toLowerCase(Locale.ROOT);
            for (String table : tables) {
                if (lower.matches("(?s).*\\b" + table + "\\b.*")) {
                    return true;
                }
            }
            return false;
        };
    }

    private synchronized void record(String sql) {
        if (Thread.currentThread().getName().startsWith(REQUEST_THREAD_PREFIX)) {
            executedSql.add(sql == null ? "" : sql);
        }
    }

    public DataSource wrap(DataSource dataSource) {
        return proxy(DataSource.class, dataSource, (target, method, args) -> {
            Object result = method.invoke(target, args);
            if (result instanceof Connection connection) {
                return wrapConnection(connection);
            }
            return result;
        });
    }

    private Connection wrapConnection(Connection connection) {
        return proxy(Connection.class, connection, (target, method, args) -> {
            Object result = method.invoke(target, args);
            if (result instanceof Statement statement) {
                String preparedSql = method.getName().startsWith("prepare") && args != null
                        && args.length > 0 && args[0] instanceof String sql ? sql : null;
                return wrapStatement(statement, preparedSql);
            }
            return result;
        });
    }

    private Statement wrapStatement(Statement statement, String preparedSql) {
        Class<?>[] interfaces = statement.getClass().getInterfaces().length == 0
                ? new Class<?>[]{Statement.class}
                : collectInterfaces(statement.getClass());
        return (Statement) Proxy.newProxyInstance(getClass().getClassLoader(), interfaces,
                handler(statement, (target, method, args) -> {
                    String name = method.getName();
                    if (name.startsWith("execute")) {
                        String sql = args != null && args.length > 0 && args[0] instanceof String s ? s : preparedSql;
                        record(name.equals("executeBatch") ? "[batch] " + sql : sql);
                    }
                    return method.invoke(target, args);
                }));
    }

    private Class<?>[] collectInterfaces(Class<?> type) {
        List<Class<?>> interfaces = new ArrayList<>();
        for (Class<?> current = type; current != null; current = current.getSuperclass()) {
            for (Class<?> candidate : current.getInterfaces()) {
                if (Statement.class.isAssignableFrom(candidate) && !interfaces.contains(candidate)) {
                    interfaces.add(candidate);
                }
            }
        }
        return interfaces.toArray(Class<?>[]::new);
    }

    @SuppressWarnings("unchecked")
    private <T> T proxy(Class<T> type, T target, Invocation invocation) {
        return (T) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{type},
                handler(target, invocation));
    }

    private InvocationHandler handler(Object target, Invocation invocation) {
        return (proxy, method, args) -> {
            try {
                return invocation.invoke(target, method, args);
            } catch (InvocationTargetException exception) {
                throw exception.getCause();
            }
        };
    }

    @FunctionalInterface
    private interface Invocation {
        Object invoke(Object target, Method method, Object[] args) throws Throwable;
    }
}
