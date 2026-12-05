package withoutc.chongchong.support.query;

import javax.sql.DataSource;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;

@TestConfiguration
public class SqlStatementCounterConfiguration {

    @Bean
    public SqlStatementCounter sqlStatementCounter() {
        return new SqlStatementCounter();
    }

    @Bean
    public static BeanPostProcessor sqlStatementCounterDataSourceWrapper(
            org.springframework.beans.factory.ObjectProvider<SqlStatementCounter> counter) {
        return new BeanPostProcessor() {
            @Override
            public Object postProcessAfterInitialization(Object bean, String beanName) {
                if (bean instanceof DataSource dataSource) {
                    return counter.getObject().wrap(dataSource);
                }
                return bean;
            }
        };
    }
}
